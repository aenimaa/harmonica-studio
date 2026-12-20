"use strict";
const HarpVault = (() => {
  const subtle = globalThis.crypto?.subtle;
  const encode = text => new TextEncoder().encode(text);
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const algorithm = {name:"AES-GCM", length:256};
  const normalize = s => s.replace(/[\s-]/g,"").toUpperCase();
  async function decrypt(envelope, password) {
    if (envelope.version !== 1) throw Error("Unknown pack");
    const material = await subtle.importKey("raw",encode(normalize(password)),"PBKDF2",false,["deriveKey"]);
    const key = await subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",iterations:600000,
      salt:bytes(envelope.salt)},material,algorithm,false,["decrypt"]);
    return subtle.decrypt({name:"AES-GCM",iv:bytes(envelope.iv)},key,bytes(envelope.data));
  }
  function unpack(clear) {
    const scores = JSON.parse(new TextDecoder().decode(clear));
    if (!Array.isArray(scores) || !scores.length || !scores.every(s =>
      typeof s.title==="string" && Array.isArray(s.lines) && s.lines.length &&
      s.lines.every(line=>Array.isArray(line)&&line.length&&line.every(e=>Number.isFinite(e.beats)&&e.beats>0&&e.beats<=12)))) {
      throw Error("Invalid pack");
    }
    return scores.map((s,i)=>({...s,id:"track-"+(i+1)}));
  }
  function storage(action, value) {
    return new Promise((resolve,reject)=>{
      const open = indexedDB.open("harmonica-melodies-v1",1);
      open.onupgradeneeded=()=>open.result.createObjectStore("packs");
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        const tx=db.transaction("packs",action==="get"?"readonly":"readwrite");
        const store=tx.objectStore("packs");
        tx.onabort=()=>{db.close();reject(tx.error)};
        try {
          const req=action==="put"?store.put(value,"current"):store[action]("current");
          tx.oncomplete=()=>{db.close();resolve(req.result)};
        } catch(e) { db.close();reject(e); }
      };
    });
  }
  async function remember(clear){
    const key=await subtle.generateKey(algorithm,false,["encrypt","decrypt"]);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await subtle.encrypt({name:"AES-GCM",iv},key,clear);
    await storage("put",{key,iv,data});
  }
  async function start(play){
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    const get=id=>document.getElementById(id);
    const form=get("unlock"), field=get("password"), status=get("notice");
    function launch(scores){
      field.value=""; form.hidden=true;get("book").hidden=false;
      get("forget").onclick=async()=>{
        if(!get("forget").dataset.confirm){
          const button=get("forget");
          button.dataset.confirm="yes";button.textContent="Tap again to remove · Password needed to restore";
          setTimeout(()=>{delete button.dataset.confirm;button.textContent="Remove from this device"},6000);
          return;
        }
        try{
          await storage("delete");
          localStorage.removeItem("harp-melodies-progress-v1");
          let daily;
          try{daily=JSON.parse(localStorage.getItem("harp-daily-v1"))}catch{localStorage.removeItem("harp-daily-v1")}
          if(daily?.track){delete daily.track;localStorage.setItem("harp-daily-v1",JSON.stringify(daily))}
          location.reload();
        }catch{status.textContent="Could not remove the saved copy."}
      };
      play(scores);
    }
    if(!subtle){status.textContent="Open the secure HTTPS app to use My Melodies.";return}
    let upgrading=false;
    try{
      const cached=await storage("get");
      if(cached){
        const {iv,key,data}=cached;
        const scores=unpack(await subtle.decrypt({name:"AES-GCM",iv},key,data));
        launch(scores);
        if(scores.some(s=>s.beginnerRank))return;
        const upgrade=document.createElement("button");
        upgrade.textContent="Update melodies · Add beginner phrases";
        get("home").after(upgrade);
        const sync=()=>upgrade.hidden=upgrading||get("home").hidden;
        window.addEventListener("hashchange",sync);sync();
        upgrade.onclick=()=>{
          upgrading=true;upgrade.hidden=true;get("book").hidden=true;form.hidden=false;
          form.querySelector("p").textContent="Enter the same password to update your offline copy. Your practice progress stays here.";
          const cancel=document.createElement("button");
          cancel.type="button";cancel.textContent="Cancel";cancel.onclick=()=>location.reload();
          form.append(cancel);field.focus();
        };
      }
    }catch{status.textContent="Couldn’t open the saved copy. Unlock again to restore it."}
    form.hidden=!get("book").hidden;
    form.onsubmit=async e=>{
      e.preventDefault();
      const button=get("download");
      if(button.disabled)return;
      button.disabled=true;
      status.textContent="Downloading…";
      try{
        const res=await fetch("./melodies.pack",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
        if(!res.ok)throw Error();
        const pack=await res.json();
        status.textContent="Unlocking…";
        let clear,scores;
        try{
          clear=await decrypt(pack,field.value);
          scores=unpack(clear);
        }catch{status.textContent="Check the password and try again.";field.select();return}
        status.textContent="";
        try{await remember(clear)}
        catch{status.textContent="Playing for this visit only. Enable device storage for offline use."}
        if(upgrading){
          if(!status.textContent)location.reload();
          else status.textContent="Could not save the update. Your previous songs are still available.";
          return;
        }
        launch(scores);
      }catch{status.textContent="Download unavailable. Check your connection and try again."}
      finally{button.disabled=false}
    };
  }
  return {start,decrypt,unpack};
})();
if(typeof module!=="undefined")module.exports=HarpVault;
