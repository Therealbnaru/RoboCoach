const root=self.registration.scope;
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||!url.href.startsWith(root))return;
 const page=req.mode==='navigate'&&[root,root+'index.html'].includes(url.origin+url.pathname);
 if(!page&&!['script','style'].includes(req.destination))return;
 event.respondWith(fetch(req).catch(async error=>{
  const cached=await (await caches.open('robocoach-shell-v1')).match(page?root+'index.html':req);
  if(!cached)throw error;
  return cached;
 }));
});
