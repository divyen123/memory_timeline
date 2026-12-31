import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { playAppSound } from "../../sound";
import { getPushNotificationStatus, subscribeToPushNotifications, unsubscribeFromPushNotifications } from "../../pushNotifications";
import { Choice, Toggle } from "./Controls";

const sounds = {sparkle:"Sparkle", chime:"Chime", bell:"Bell", pop:"Pop"};
const events = {create:"New memory", update:"Update memory", reminder:"In-app reminder"};

export default function Notifications({settings, change, notify}){
  const [pushStatus, setPushStatus] = useState({state:"checking", subscribed:false});
  const [isPushBusy, setIsPushBusy] = useState(false);
  useEffect(()=>{
    let active = true;

    const refreshPushStatus = async() => {
      try{
        const nextStatus = await getPushNotificationStatus();
        if(active){
          setPushStatus(nextStatus);
        }
      }catch(error){
        if(active){
          setPushStatus({
            state:"error",
            subscribed:false,
            permission:"default",
            publicKey:"",
            error
          });
        }
      }
    };
    const handleVisibilityChange = () => {
      if(document.visibilityState === "visible"){
        void refreshPushStatus();
      }
    };

    void refreshPushStatus();
    window.addEventListener("focus", refreshPushStatus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return ()=>{
      active = false;
      window.removeEventListener("focus", refreshPushStatus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  },[]);

  const handlePushNotificationsChange = async(enabled) => {
    if(isPushBusy){
      return;
    }

    setIsPushBusy(true);
    setPushStatus((current)=>({
      ...current,
      state:enabled ? "subscribing" : "unsubscribing"
    }));

    try{
      if(enabled){
        await subscribeToPushNotifications(pushStatus.publicKey);
        notify("Push notifications enabled on this browser.");
      }else{
        const result = await unsubscribeFromPushNotifications();
        notify(result.serverSynced
          ? "Push notifications disabled on this browser."
          : "Push notifications disabled on this browser. Server cleanup will retry automatically.");
      }
    }catch(error){
      if(error.code === "PUSH_DENIED"){
        notify("Notifications are blocked. Allow them for this site in browser settings, then try again.");
      }else if(error.code === "PUSH_DISMISSED"){
        notify("Notification permission was not granted.");
      }else if(error.code === "PUSH_UNCONFIGURED"){
        notify("Push notifications are not configured on the server.");
      }else{
        notify(error.response?.data?.message || error.message || "Push notification update failed");
      }
    }finally{
      try{
        setPushStatus(await getPushNotificationStatus());
      }catch(error){
        setPushStatus({
          state:"error",
          subscribed:false,
          permission:"default",
          publicKey:"",
          error
        });
      }
      setIsPushBusy(false);
    }
  };

  const getPushStatusText = () => ({
    checking:"Checking push availability...",
    subscribing:"Waiting for browser permission...",
    unsubscribing:"Turning off push notifications...",
    subscribed:"Enabled on this browser. Reminders can arrive when Memory Timeline is closed.",
    available:pushStatus.permission === "granted"
      ? "Ready to enable on this browser."
      : "Turn on alerts for upcoming memories. Your browser will ask permission once.",
    denied:"Blocked by the browser. Allow notifications for this site in browser settings, then return here.",
    "install-required":"On iPhone or iPad, add Memory Timeline to the Home Screen, open it there, then enable push notifications.",
    insecure:"Push notifications require HTTPS (localhost is supported for development).",
    unsupported:"This browser does not support Web Push notifications.",
    unconfigured:pushStatus.subscribed
      ? "This browser is subscribed, but server push delivery is not configured."
      : "Push delivery is not configured on the server.",
    error:pushStatus.subscribed
      ? "Subscribed in this browser, but server status is temporarily unavailable."
      : "Could not check push availability. Check your connection and try again."
  }[pushStatus.state] || "Push notifications are configured separately on each browser.");
  return (
    <>
      <div className="pf-panel pf-stack">
        <h2>Notifications</h2>
        <div className="pf-row">
          <div><h3>Reminder timing</h3><p>This applies to desktop and mobile.</p></div>
          <Choice label="Reminder starts" value={settings.reminderLeadDays} onChange={value=>change({reminderLeadDays:Number(value)})}
            options={{1:"1 day before",2:"2 days before",3:"3 days before",5:"5 days before",7:"1 week before"}}/>
        </div>
        <Toggle label="Push notifications" checked={pushStatus.subscribed} description={getPushStatusText()}
          disabled={isPushBusy || (!pushStatus.subscribed && pushStatus.state !== "available")}
          onChange={handlePushNotificationsChange}/>
      </div>
      <div className="pf-panel pf-stack">
        <h2>Sounds</h2>
        <Toggle label="In-app reminder sounds" checked={settings.soundEnabled} onChange={soundEnabled=>change({soundEnabled})}/>
        <div className="pf-sounds">
          {Object.entries(events).map(([type,label])=>(
            <div key={type}>
              <Choice label={label} value={settings[type + "Sound"]} options={sounds}
                onChange={value=>change({[type + "Sound"]:value})}/>
              <button type="button" className="pf-button" aria-label={"Test " + label.toLowerCase() + " sound"}
                onClick={()=>playAppSound(type,{...settings,soundEnabled:true})}><Play/></button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
