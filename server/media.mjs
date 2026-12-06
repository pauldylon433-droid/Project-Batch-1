import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';

// Stream only the listed public assets. MP4 seeking requires byte ranges.
const files = new Map([['/demo-video.mp4','video/mp4'], ['/plan.pdf','application/pdf']]);
export async function serveMedia(req,res,root,pathname) {
  const type=files.get(pathname);
  if (!type) return false;
  if (!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405,{'Allow':'GET, HEAD'}).end();
    return true;
  }
  const file=path.join(root,pathname.slice(1));
  let info;
  try {info=await stat(file);} catch {res.writeHead(404).end();return true;}
  if(!info.isFile() || !info.size){res.writeHead(404).end();return true;}
  let start=0,end=info.size-1;
  const headers={'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'};
  const range=/^bytes=(\d*)-(\d*)$/i.exec(req.method==='GET' && !req.headers['if-range'] && req.headers.range || '');
  if(range && (range[1] || range[2])) {
    if(range[1]){
      start=Number(range[1]);
      if(range[2]) end=Math.min(end,Number(range[2]));
    }else start=Math.max(0,info.size-Number(range[2]));
    if (start>end || start>=info.size) {
      res.writeHead(416,{...headers,'Content-Range':'bytes */'+info.size}).end();return true;
    }
    headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size;
  }
  if (res.destroyed) return true;
  headers['Content-Length']=end-start+1;
  res.writeHead(headers['Content-Range']?206:200,headers);
  if(req.method==='HEAD'){res.end();return true;}
  const stream=createReadStream(file,{start,end});
  stream.on('error',()=>res.destroy());
  res.once('close',()=>stream.destroy());
  stream.pipe(res);
  return true;
}
