const minute = 60000;
const hour = 60 * minute;
const day = 24 * hour;
const names = new Intl.Collator(undefined, {numeric:true, sensitivity:"base"});

function timestamp(value){
  if(typeof value !== "string" && typeof value !== "number"){ return null; }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function trashItems(memories, retentionDays = 30){
  return memories.map(memory=>{
    const {_id, title, deletedAt, hiddenAt, trashExpiresAt} = memory;
    const deleted = timestamp(deletedAt);
    const expiresAt = timestamp(trashExpiresAt) ?? (
      deleted !== null && Number.isFinite(retentionDays) && retentionDays > 0
        ? timestamp(deleted + retentionDays * day) : null
    );
    // Keep hidden content out of search, accessible names and photo requests.
    if(hiddenAt || String(title || "").trim().toLowerCase() === "app/hide-image/"){
      return {_id, title:"Hidden memory", private:true, deletedAt, expiresAt};
    }
    return {...memory, expiresAt};
  });
}

export function timeLeft(expiresAt, now = Date.now()){
  if(!Number.isFinite(expiresAt) || !Number.isFinite(now)){ return ""; }
  const remaining = expiresAt - now;
  if(remaining <= 0){ return "Due now"; }
  if(remaining < minute){ return "<1 min left"; }
  if(remaining < hour){ return `${Math.ceil(remaining / minute)} min left`; }
  if(remaining < day){ return `${Math.ceil(remaining / hour)} hr left`; }
  const days = Math.ceil(remaining / day);
  return days === 1 ? "1 day left" : `${days} days left`;
}

export function matchTrash(items, search = "", sort = "recent"){
  const text = search.trim().toLowerCase();
  const matches = items.filter(item=>!text || [item.title, item.category].some(
    value=>String(value || "").toLowerCase().includes(text)
  ));
  return matches.sort((a,b)=>{
    if(sort === "name"){ return names.compare(a.title || "", b.title || ""); }
    if(sort === "expiry"){ return (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity); }
    return (timestamp(b.deletedAt) ?? -Infinity) - (timestamp(a.deletedAt) ?? -Infinity);
  });
}
