let current;
function loadScript(src, attributes = {}) {
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;
    script.crossOrigin='anonymous';
    for(const [k,v] of Object.entries(attributes)) script.setAttribute(k,v);
    script.onload=resolve;
    script.onerror=()=>reject(Error('Sign-in services could not be loaded. Try again later.'));
    document.head.append(script);
  });
}
async function initialize({mount, onChange}) {
  const response=await fetch('/api/admin/config',{cache:'no-store'});
  if(!response.ok) throw Error('Admin sign-in is not available yet.');
  const {publishableKey}=await response.json();
  if(typeof publishableKey!=='string'||!/^pk_(test|live)_[A-Za-z0-9+/_=-]+$/.test(publishableKey)) throw Error('Admin sign-in configuration is invalid.');
  const encoded=publishableKey.slice(publishableKey.indexOf('_',3)+1).replaceAll('-','+').replaceAll('_','/');
  const decoded=atob(encoded);
  if(!decoded.endsWith('$')) throw Error('Admin sign-in configuration is invalid.');
  const domain=decoded.slice(0,-1);
  if(!/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/i.test(domain)) throw Error('Admin sign-in configuration is invalid.');
  await loadScript('https://'+domain+'/npm/@clerk/ui@1/dist/ui.browser.js');
  await loadScript('https://'+domain+'/npm/@clerk/clerk-js@6/dist/clerk.browser.js',{'data-clerk-publishable-key':publishableKey});
  current=window.Clerk;
  await current.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
  let previous, mounted=false;
  const synchronize=()=>{
    const id=current.session?.id||null;
    if(previous===id)return;
    previous=id;
    if(id&&mounted){current.unmountSignIn(mount);mounted=false;}
    if(!id&&!mounted){current.mountSignIn(mount,{routing:'hash',forceRedirectUrl:location.pathname});mounted=true;}
    onChange(id);
  };
  current.addListener(synchronize);
  synchronize();
}
async function headers(expectedSession) {
  if(!expectedSession||current?.session?.id!==expectedSession) throw Error('Session ended');
  const token=await current.session.getToken();
  if(!token||current?.session?.id!==expectedSession) throw Error('Session ended');
  return {'Authorization':'Bearer '+token,'Content-Type':'application/json'};
}
async function signOut() {
  // Clear the provider session, not merely the local UI.
  if(current) await current.signOut();
}
window.AdminSession={initialize,headers,signOut};
