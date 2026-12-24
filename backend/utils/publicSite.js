const pages = {home:"/",about:"/about",services:"/services",portfolio:"/portfolio",contact:"/contact",quote:"/request-quote",workshop:"/workshop",materials:"/materials",experience:"/experience",faq:"/faq",videos:"/videos",terms:"/terms",privacy:"/privacy",downloads:"/downloads"};
const slug = value => String(value||"").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function keyFor(path) {
  const key=Object.keys(pages).find(k=>pages[k]===path);
  return key && key[0].toUpperCase()+key.slice(1);
}
function visibleSite(page) {
  if (!page) return null;
  if (page.withdrawn) return {withdrawn:true,sections:[]};
  const site=page.content;
  const visible=path=>!keyFor(path)||site["page"+keyFor(path)+"Published"]!==false;
  const sections=site.sections.filter(row=>!row.disabled && visible(row.page) &&
    (row.kind!=="Portfolio"||visible("/portfolio")) && (row.kind!=="Product"||visible("/services")));
  const result={...site,sections,seoSiteUrl:site.seoSiteUrl||process.env.PUBLIC_SITE_URL||process.env.CLIENT_URL||""};
  for(const path of Object.values(pages)){
    if(visible(path))continue;
    delete result["navigation"+path];
    for(const key of Object.keys(result))if(key.startsWith("seo"+keyFor(path)))delete result[key];
  }
  return result;
}
const escape=value=>String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
function metadata(html,path,site){
  const detail=path.match(/^\/(services|portfolio)\/([^/]+)$/);
  const key=keyFor(detail?"/"+detail[1]:path);
  const rows=site?.sections||[];
  let item=rows.find(s=>s.page===path);
  if(detail){
    const kind=detail[1]==="portfolio"?"Portfolio":"Product";
    item=rows.find(s=>s.kind===kind && slug(s.slug||s.heading)===detail[2]);
    if(!item && kind==="Product"){
      const heading=rows.filter(s=>s.kind==="Services").flatMap(s=>s.text.split("\n")).find(h=>slug(h)===detail[2]);
      if(heading)item={heading};
    }
  }
  const missing=!!site && !site.withdrawn && (detail?!item:!key&&!item);
  if(!site||site.withdrawn||missing||site["page"+key+"Published"]===false)
    return {html:html.replace("</head>",'<meta name="robots" content="noindex,nofollow"></head>'),status:missing?404:200};
  const field=k=>site["seo"+key+k];
  const title=item?.metaTitle|| (detail&&item?.heading?item.heading+" · "+site.name:field("Title")||item?.heading||site.title||site.name);
  const description=item?.metaDescription||field("Description")||item?.text||site.description;
  const canonical=(!detail&&field("Canonical"))||(site.seoSiteUrl&&site.seoSiteUrl.replace(/\/$/,"")+path);
  const source=item?.image||field("Image");
  const origin=site.seoSiteUrl||process.env.PUBLIC_SITE_URL||process.env.CLIENT_URL;
  const image=origin && source?.startsWith("/api/media/") ? origin.replace(/\/$/,"")+source : source;
  const tags=[["description",description],["og:title",detail?title:field("OgTitle")||title],["og:description",detail?description:field("OgDescription")||description],["og:image",image],["og:url",canonical],["robots",field("NoIndex")?"noindex,nofollow":"index,follow"]];
  const head=tags.filter(([,v])=>v).map(([k,v])=>'<meta '+(k.startsWith("og:")?"property":"name")+'="'+k+'" content="'+escape(v)+'">').join("")+
    (canonical?'<link rel="canonical" href="'+escape(canonical)+'">':"");
  return {status:200,html:html.replace(/<title>.*?<\/title>/,()=>"<title>"+escape(title)+"</title>").replace(/<meta\s+(?:name="description"|property="og:(?:title|description)")\s+[^>]*>/g,"").replace("</head>",()=>head+"</head>")};
}
module.exports={pages,slug,visibleSite,metadata};
