'use strict';
// Preserve links to the original dashboard while leaving landing-page anchors alone.
(() => {
  const pages=new Set(['overview','items','problems','departments','analytics','chat','sources','residents','admin']);
  function redirectLegacyHash(){
    const current=window.location;
    if(current.pathname!=='/'&&current.pathname!=='/index.html')return;
    if(!pages.has(current.hash.slice(1)))return;
    current.replace('/demo/'+current.search+current.hash);
  }
  window.addEventListener('hashchange',redirectLegacyHash);
  redirectLegacyHash();
})();
