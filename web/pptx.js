/* KETI 논문 리뷰 템플릿(base.pptx)에 장표를 채워 .pptx를 만든다. */
(function(root){
const EMU=914400, E=v=>Math.round(v*EMU);
const X=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
const NS='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const GRP='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const F=(name)=>`<a:latin typeface="${name}" pitchFamily="50" charset="-127"/><a:ea typeface="${name}" pitchFamily="50" charset="-127"/>`;
const FB='나눔스퀘어 Bold', FR='나눔스퀘어', FX='나눔스퀘어 ExtraBold';
/* **굵게** 를 run으로 */
function runs(text,sz,font,extra=''){
  const parts=String(text).split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  return parts.map(p=>{const b=/^\*\*.*\*\*$/.test(p);const t=b?p.slice(2,-2):p;
    return `<a:r><a:rPr lang="ko-KR" altLang="en-US"${sz?` sz="${sz}"`:''}${b?' b="1"':''} dirty="0">${extra}${F(font)}</a:rPr><a:t>${X(t)}</a:t></a:r>`}).join('');
}
const BU=[
 '<a:buFont typeface="Wingdings" panose="05000000000000000000" pitchFamily="2" charset="2"/><a:buChar char="v"/>',
 '<a:buFont typeface="Arial" panose="020B0604020202020204" pitchFamily="34" charset="0"/><a:buChar char="•"/>',
 '<a:buFont typeface="Wingdings" panose="05000000000000000000" pitchFamily="2" charset="2"/><a:buChar char="§"/>'];
const SZ=[1600,1400,1300];
const blank=lvl=>`<a:p><a:pPr marL="0" indent="0"><a:buNone/></a:pPr><a:endParaRPr lang="ko-KR" altLang="en-US" sz="${lvl?1000:1200}" dirty="0"/></a:p>`;
function bulletParas(items){
  let out='',prev=-1;
  items.forEach((it,i)=>{
    const lvl=Math.max(0,Math.min(2,it.lvl|0));
    if(lvl===0&&i>0)out+=blank(0);
    if(lvl>0&&prev===0)out+=blank(1);
    out+=`<a:p><a:pPr${lvl?` lvl="${lvl}"`:''}>${BU[lvl]}</a:pPr>${runs(it.t,SZ[lvl],lvl?FR:FB)}</a:p>`;
    prev=lvl;
  });
  return out||'<a:p><a:endParaRPr lang="ko-KR" altLang="en-US" dirty="0"/></a:p>';
}
const titlePh=(id,t)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="제목 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${runs(t,0,FX)}</a:p></p:txBody></p:sp>`;
const numPh=(id,n)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="슬라이드 번호 개체 틀"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" sz="quarter" idx="12"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:fld id="{5BA29AB6-400A-4992-BCD3-762F3138DDB2}" type="slidenum"><a:rPr lang="ko-KR" altLang="en-US"/><a:t>${n}</a:t></a:fld></a:p></p:txBody></p:sp>`;
const bodyPh=(id,x,y,w,h,paras)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="내용 개체 틀"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm></p:spPr><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
function tbox(id,x,y,w,h,paras,{anchor='t',line=false}={}){
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="TextBox ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>${line?'<a:ln w="12700"><a:solidFill><a:srgbClr val="1F2A5C"/></a:solidFill></a:ln>':''}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
}
const para=(t,{sz=1600,font=FR,algn='l',color}={})=>`<a:p><a:pPr algn="${algn}"><a:buNone/></a:pPr>${runs(t,sz,font,color?`<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`:'')}</a:p>`;
function pic(id,rid,img,x,y,w,h){
  const ar=img.w/img.h;let pw=w,ph=w/ar;if(ph>h){ph=h;pw=h*ar}
  const px=x+(w-pw)/2,py=y+(h-ph)/2;
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="그림 ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${E(px)}" y="${E(py)}"/><a:ext cx="${E(pw)}" cy="${E(ph)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}
/* slide: {kind:'title'|'info'|'bullets'|'figure'|'split', title, bullets:[{t,lvl}], img:{data:Uint8Array,ext,w,h}, caption, message, notes} */
function slideXml(s,n,meta){
  let sp='',id=2;const rels=[];let imgRid=null;
  if(s.img){imgRid='rId3';}
  if(s.kind==='title'){
    sp+=numPh(id++,n);
    sp+=`<p:sp><p:nvSpPr><p:cNvPr id="${id++}" name="텍스트 개체 틀 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="13"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l"/>${runs('['+(s.title||meta.paperTitle)+']',3200,FX)}</a:p></p:txBody></p:sp>`;
    sp+=tbox(id++,8.2,6.1,4.85,0.9,para(meta.date||'',{sz:2000,algn:'r',font:FR,color:'262626'})+para(meta.presenter||'',{sz:2000,algn:'r',font:FR,color:'262626'}),{anchor:'ctr'});
  }else{
    sp+=titlePh(id++,s.title||'');sp+=numPh(id++,n);
    if(s.kind==='info'){
      sp+=tbox(id++,0.39,0.73,12.47,0.9,para(meta.paperTitle,{sz:2000,font:FB,algn:'ctr'}));
      const L=[meta.venue,meta.authors].filter(Boolean).map(t=>para(t,{sz:1500,algn:'ctr'})).join('<a:p><a:pPr algn="ctr"><a:buNone/></a:pPr><a:endParaRPr lang="ko-KR" sz="800"/></a:p>');
      if(s.img){sp+=tbox(id++,0.5,1.75,5.9,2.2,L);sp+=pic(id++,imgRid,s.img,6.75,1.7,6.1,5.2);
        if(s.bullets?.length)sp+=bodyPh(id++,0.5,4.0,5.9,2.9,bulletParas(s.bullets));}
      else{sp+=tbox(id++,0.5,1.75,12.3,1.4,L);if(s.bullets?.length)sp+=bodyPh(id++,0.6,3.3,12.1,3.6,bulletParas(s.bullets));}
    }else if(s.kind==='figure'&&s.img){
      const capH=s.caption?0.5:0, msgH=s.message?0.9:0;
      sp+=pic(id++,imgRid,s.img,0.6,0.95,12.1,5.95-capH-msgH);
      if(s.caption)sp+=tbox(id++,0.6,6.9-capH-msgH,12.1,0.45,para(s.caption,{sz:1200,algn:'ctr',color:'595959'}));
      if(s.message)sp+=tbox(id++,1.2,6.9-msgH+0.05,10.9,0.75,para(s.message,{sz:1500,algn:'ctr',font:FB}),{anchor:'ctr',line:true});
    }else if(s.kind==='split'&&s.img){
      sp+=bodyPh(id++,0.45,0.92,6.2,6.0,bulletParas(s.bullets||[]));
      sp+=pic(id++,imgRid,s.img,6.85,1.0,6.0,s.caption?5.4:5.9);
      if(s.caption)sp+=tbox(id++,6.85,6.45,6.0,0.45,para(s.caption,{sz:1100,algn:'ctr',color:'595959'}));
    }else{
      const msgH=s.message?1.0:0;
      sp+=bodyPh(id++,0.45,0.92,12.72,6.1-msgH,bulletParas(s.bullets||[]));
      if(s.message)sp+=tbox(id++,1.2,6.05,10.9,0.8,para(s.message,{sz:1500,algn:'ctr',font:FB}),{anchor:'ctr',line:true});
    }
  }
  return HEAD+`<p:sld ${NS}><p:cSld><p:spTree>${GRP}${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}
function notesXml(text){
  const ps=String(text||'').split('\n').map(t=>`<a:p><a:r><a:rPr lang="ko-KR" altLang="en-US" dirty="0"/><a:t>${X(t)}</a:t></a:r></a:p>`).join('')||'<a:p><a:endParaRPr lang="ko-KR"/></a:p>';
  return HEAD+`<p:notes ${NS}><p:cSld><p:spTree>${GRP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="슬라이드 이미지"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="슬라이드 노트"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${ps}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}
async function buildPptx(JSZip,base,slides,meta){
  const z=await JSZip.loadAsync(base);
  let ct=await z.file('[Content_Types].xml').async('string');
  let pres=await z.file('ppt/presentation.xml').async('string');
  let prels=await z.file('ppt/_rels/presentation.xml.rels').async('string');
  let ids='';
  slides.forEach((s,i)=>{
    const n=i+1, layout=s.kind==='title'?'slideLayout18.xml':'slideLayout3.xml';
    z.file(`ppt/slides/slide${n}.xml`,slideXml(s,n,meta));
    let r=`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/${layout}"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${n}.xml"/>`;
    if(s.img){const f=`rv_img${n}.${s.img.ext}`;z.file('ppt/media/'+f,s.img.data);r+=`<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${f}"/>`}
    z.file(`ppt/slides/_rels/slide${n}.xml.rels`,HEAD+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r}</Relationships>`);
    z.file(`ppt/notesSlides/notesSlide${n}.xml`,notesXml(s.notes));
    z.file(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`,HEAD+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${n}.xml"/></Relationships>`);
    ct=ct.replace('</Types>',`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/></Types>`);
    prels=prels.replace('</Relationships>',`<Relationship Id="rIdS${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/></Relationships>`);
    ids+=`<p:sldId id="${255+n}" r:id="rIdS${n}"/>`;
  });
  pres=pres.replace(/<p:sldIdLst\/>|<p:sldIdLst>.*?<\/p:sldIdLst>/s,`<p:sldIdLst>${ids}</p:sldIdLst>`);
  z.file('[Content_Types].xml',ct);z.file('ppt/presentation.xml',pres);z.file('ppt/_rels/presentation.xml.rels',prels);
  return z.generateAsync({type:'uint8array',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}
root.buildPptx=buildPptx;
})(typeof window!=='undefined'?window:globalThis);
