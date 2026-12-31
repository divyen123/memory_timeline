import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, ChevronRight, Heart, Images, Mail, PencilLine, Plus, Trash2 } from "lucide-react";
import { getMemories, getMemoryImageUrl, getProfile, updateProfile } from "../../services/api";
import { categories, hasCategoryCounts, loadCategoryCounts } from "../../profileCategories";
import { compressFirstProfilePhoto } from "../onboarding/profilePhoto";
import SmartImage from "../SmartImage";
import { ProfileDialog } from "./ProfileDialog";

function MemoryChart({counts:profileCounts, total, favorites}){
  const navigate = useNavigate();
  const [highlight, setHighlight] = useState("");
  const [fallback, setFallback] = useState(null);
  const [failed, setFailed] = useState(false);
  const needsCounts = total > 0 && !hasCategoryCounts(profileCounts, total);
  const counts = needsCounts ? fallback : profileCounts;

  useEffect(()=>{
    if(!needsCounts || failed){ return; }
    const controller = new AbortController();
    loadCategoryCounts(total, controller.signal)
      .then(result=>{ if(!controller.signal.aborted){ setFallback(result); } })
      .catch(()=>{ if(!controller.signal.aborted){ setFailed(true); } });
    return ()=>controller.abort();
  }, [needsCounts, total, failed]);

  const items = categories.map((category, index)=>({
    category, count:counts?.[category] || 0, color:"var(--slice-" + index + ")"
  })).filter(item=>item.count).sort((a,b)=>b.count - a.count);
  const selected = items.find(item=>item.category === highlight);
  const open = category=>navigate("/timeline", {state:{category}});

  return (
    <div className="pf-panel pf-chart">
      <div className="pf-heading">
        <h2>Memories by category</h2>
        <button className="pf-button pf-favorites" onClick={()=>navigate("/timeline", {state:{favorites:true}})}>
          <Heart/>{favorites} {favorites === 1 ? "favorite" : "favorites"}
        </button>
      </div>
      {!total ? (
        <div className="pf-empty">
          <Images/><p>Your categories will appear here when you add a memory.</p>
          <button className="pf-button pf-primary" onClick={()=>navigate("/add")}><Plus/>Add memory</button>
        </div>
      ) : !counts && failed ? (
        <div className="pf-row">
          <p role="alert">Couldn’t load categories for {total} {total === 1 ? "memory" : "memories"}.</p>
          <button className="pf-button" onClick={()=>setFailed(false)}>Try again</button>
        </div>
      ) : !counts ? <p role="status">Loading categories…</p> : (
        <div className="pf-chart-body" onMouseLeave={()=>setHighlight("")}>
          <div className="pf-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {items.map(({category, color, count}, index)=>{
                const start = items.slice(0,index).reduce((sum, item)=>sum + item.count, 0) / total * 100;
                const length = count / total * 100;
                const gap = items.length === 1 ? 0 : Math.min(.75, length / 3);
                return <circle key={category} cx="60" cy="60" r="49" fill="none" pathLength="100"
                  stroke={color} strokeDasharray={(length - gap) + " 100"} strokeDashoffset={-start - gap/2}
                  onMouseEnter={()=>setHighlight(category)} onClick={()=>open(category)}
                  data-active={selected ? highlight === category : undefined}/>;
              })}
            </svg>
            <span>{selected ? selected.count : total}
              <small>{selected ? selected.category : total === 1 ? "memory" : "memories"}</small>
            </span>
          </div>
          <div className="pf-legend">
            {items.map(({category, count, color})=>(
              <button key={category} onClick={()=>open(category)} data-active={category === highlight}
                title={"View " + category + " memories"}
                onMouseEnter={()=>setHighlight(category)} onFocus={()=>setHighlight(category)} onBlur={()=>setHighlight("")}>
                <i style={{background:color}}/>{category} <b>{count}</b><ChevronRight/>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RecentPrints(){
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  useEffect(()=>{
    let current = true;
    getMemories({limit:12, page:1, sort:"newest"}).then(({data})=>{
      if(current){ setItems(data.memories.filter(item=>getMemoryImageUrl(item,"cards")).slice(0,3)); }
    }).catch(()=>{ /* A missing photo strip should not block profile editing. */ });
    return ()=>{ current = false; };
  }, []);
  if(!items.length){ return null; }
  return (
    <div className="pf-prints" role="group" aria-label="Timeline highlights">
      {items.map((item, index)=>(
        <button key={item._id} style={{"--position":index - (items.length-1)/2}}
          title={item.title} aria-label={"Open " + (item.title || "memory")}
          onClick={()=>navigate("/memory/" + item._id, {state:{returnTo:"/profile"}})}>
          <span><SmartImage src={getMemoryImageUrl(item,"cards")} alt="" detectFaces={false}/></span>
          <small>{item.title || "Memory"}</small>
        </button>
      ))}
    </div>
  );
}

export default function ProfileOverview({notify}){
  const [user, setUser] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const [dialog, setDialog] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [preparing, setPreparing] = useState(false);
  const nameInput = useRef(null);
  const file = useRef(null);
  useEffect(()=>{
    let live = true;
    getProfile().then(({data})=>{ if(live){ setUser(data); } })
      .catch(()=>{ if(live){ setError(true); } });
    return ()=>{ live = false; };
  }, [retry]);

  if(error){
    return <div className="pf-panel pf-empty">
      <p role="alert">We couldn’t load your profile.</p>
      <button className="pf-button" onClick={()=>{ setError(false); setRetry(retry+1); }}>Try again</button>
    </div>;
  }
  if(!user){ return <div className="pf-panel pf-empty" role="status">Loading profile…</div>; }
  const {name, age, email, profilePhoto, categoryCounts, memoryCount, favoriteCount} = user;
  const initial = (name || email || "U").charAt(0).toUpperCase();
  const close = ()=>setDialog("");
  const save = async changes=>{
    const {data} = await updateProfile({name, age, email, ...changes});
    setUser({...user, ...changes, ...data});
    notify(dialog === "edit" ? "Profile updated" : photo ? "Profile photo updated" : "Profile photo removed");
    close();
  };
  const choose = async event=>{
    const source = event.target.files?.[0];
    if(!source){ return; }
    event.target.value = "";
    setPreparing(true);
    setPhotoError("");
    try{ setPhoto(await compressFirstProfilePhoto(source)); }
    catch(err){ setPhotoError(err.message); }
    finally{ setPreparing(false); }
  };

  return (
    <div className="pf-stack">
      <div className="pf-panel pf-identity">
        <button className="pf-avatar" aria-label="Edit profile photo" title="Edit profile photo"
          onClick={()=>{ setPhoto(profilePhoto); setPhotoError(""); setDialog("photo"); }}>
          {profilePhoto ? <img src={profilePhoto} alt=""/> : <span>{initial}</span>}
          <i><Camera/></i>
        </button>
        <div className="pf-bio">
          <h2>{name || "My profile"}</h2>
          <p><Mail/>{email}</p>
          {age != null && age !== "" && <p>Age {age}</p>}
          <button className="pf-button pf-primary" onClick={()=>setDialog("edit")}><PencilLine/>Edit profile</button>
        </div>
        {memoryCount > 0 && <RecentPrints/>}
      </div>
      <MemoryChart counts={categoryCounts} total={memoryCount} favorites={favoriteCount}/>
      {dialog === "edit" && (
        <ProfileDialog title="Edit profile" confirm="Save profile" onClose={close} inputRef={nameInput}
          onConfirm={form=>save({name:form.get("name").trim(), age:form.get("age"), email:form.get("email").trim()})}>
          <label className="pf-field">Name<input ref={nameInput} name="name" autoComplete="name" defaultValue={name}/></label>
          <label className="pf-field">Email<input name="email" type="email" autoComplete="email" defaultValue={email} required/></label>
          <label className="pf-field">Age<input name="age" type="number" min="0" step="1" defaultValue={age ?? ""}/></label>
        </ProfileDialog>
      )}
      {dialog === "photo" && (
        <ProfileDialog title="Profile photo" confirm={photo || !profilePhoto ? "Save photo" : "Remove photo"} onClose={close}
          disabled={preparing || (photo || "") === (profilePhoto || "")} onConfirm={()=>save({profilePhoto:photo})}>
          <div className="pf-avatar">{photo ? <img src={photo} alt="Photo preview"/> : <span>{initial}</span>}</div>
          <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={choose}/>
          <div className="pf-actions pf-center">
            <button type="button" className="pf-button" disabled={preparing} onClick={()=>file.current.click()}>
              <Camera/>{preparing ? "Preparing…" : "Choose photo"}
            </button>
            {photo && <button type="button" className="pf-button" disabled={preparing} onClick={()=>setPhoto("")}>
              <Trash2/>Remove
            </button>}
          </div>
          <p className="pf-center">JPG, PNG or WebP up to 8 MB</p>
          {photoError && <p role="alert">{photoError}</p>}
        </ProfileDialog>
      )}
    </div>
  );
}
