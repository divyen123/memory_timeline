import React,{Suspense,useCallback,useEffect,useRef,useState} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getSession, loginUser, refreshSession, registerUser } from "../services/api";
import OnboardingFlow from "../components/onboarding/OnboardingFlow";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import { setAuthenticatedUser } from "../auth";
import { getApiErrorMessage } from "../services/apiError";
import AuthForm from "../components/AuthForm";
import AuthStage, { AuthEmblem } from "../components/AuthStage";

const LoginIntroMotion = React.lazy(()=>import("../components/LoginIntroMotion"));
const ACCOUNT_DELETE_MESSAGE_KEY = "memory-account-delete-message";

function Login(){

const {state} = useLocation();
const [email,setEmail] = useState(()=>typeof state?.recoveryEmail === "string" ? state.recoveryEmail : "");
const [message,setMessage] = useState(()=>state?.passwordChanged ? "Password updated. Please log in again." : sessionStorage.getItem(ACCOUNT_DELETE_MESSAGE_KEY) || "");
const [isNotice,setIsNotice] = useState(Boolean(message));
const [authMode,setAuthMode] = useState("login");
const [introStatus,setIntroStatus] = useState("idle");
const [showOnboarding,setShowOnboarding] = useState(false);
const [loginStatus,setLoginStatus] = useState("idle");
const [sessionStatus,setSessionStatus] = useState("checking");
const introCompletedRef = useRef(false);
const onboardingRequiredRef = useRef(false);
const loginStartedRef = useRef(false);
const refreshAbortRef = useRef(null);
const authHeadingRef = useRef(null);

const navigate = useNavigate();

useAutoDismissMessage(sessionStatus === "guest" ? message : "", setMessage);

useEffect(() => {
  // Neither the first session check nor typing should move keyboard focus.
  authHeadingRef.current?.focus();
}, [authMode]);

useEffect(() => {
  sessionStorage.removeItem(ACCOUNT_DELETE_MESSAGE_KEY);
}, []);

useEffect(() => {
  let active = true;
  const controller = new AbortController();

  refreshAbortRef.current = controller;

  const restoreExistingSession = async() => {
    try{
      const {data} = await getSession({signal:controller.signal});

      if(!active || loginStartedRef.current){
        return;
      }

      setAuthenticatedUser(data.userId, data.token);
      navigate("/timeline", {replace:true});
    }catch{
      try{
        const {data} = await refreshSession({signal:controller.signal});

        if(!active || loginStartedRef.current){
          return;
        }

        setAuthenticatedUser(data.userId, data.token);
        navigate("/timeline", {replace:true});
      }catch{
        if(active && !loginStartedRef.current){
          setSessionStatus("guest");
        }
      }
    }
  };

  restoreExistingSession();

  return () => {
    active = false;
    controller.abort();

    if(refreshAbortRef.current === controller){
      refreshAbortRef.current = null;
    }
  };
}, [navigate]);

const finishIntro = useCallback(() => {
  if(introCompletedRef.current){
    return;
  }

  introCompletedRef.current = true;
  setIntroStatus("idle");

  if(onboardingRequiredRef.current){
    setLoginStatus("idle");
    setShowOnboarding(true);
    return;
  }

  navigate("/timeline", {replace:true});
}, [navigate]);

const switchMode = () => {
  if(loginStatus !== "idle"){ return; }
  setMessage("");
  setAuthMode(authMode === "login" ? "register" : "login");
};

const submitCredentials = async (password) => {
  if(loginStatus !== "idle"){ return; }

  const registering = authMode === "register";
  const credentials = {email:email.trim(), password};
  setMessage("");
  setIsNotice(false);
  setLoginStatus("loading");

  try{
    if(registering){
      await registerUser(credentials);
      setEmail(credentials.email);
      setLoginStatus("idle");
      setAuthMode("login");
      setIsNotice(true);
      setMessage("Account created. Log in to start your timeline.");
      return;
    }

    loginStartedRef.current = true;
    refreshAbortRef.current?.abort();
    const {data} = await loginUser(credentials);
    setAuthenticatedUser(data.userId, data.token);
    onboardingRequiredRef.current = Boolean(data.onboardingRequired);
    introCompletedRef.current = false;
    setLoginStatus("success");
    setTimeout(() => setIntroStatus("playing"), 420);
  }
  catch(err){
    setMessage(getApiErrorMessage(err, registering ? "Registration failed" : "Login failed"));
    setLoginStatus("idle");
  }
};

useEffect(() => {
  if(introStatus !== "playing"){
    return;
  }

  // Recover from a stalled player or a slow lazy import, but respect an intentional pause.
  const timer = setTimeout(finishIntro, 6500);

  return () => clearTimeout(timer);
}, [finishIntro, introStatus]);

if(sessionStatus === "checking"){
  return (
    <div className="auth-page auth-loading" role="status" aria-label="Checking your session">
      <AuthEmblem />
    </div>
  );
}

if(introStatus !== "idle"){
  return (
    <Suspense fallback={<div className="login-intro-overlay" role="status" aria-label="Opening Memory Timeline" />}>
      <LoginIntroMotion onComplete={finishIntro} onStatusChange={setIntroStatus} paused={introStatus === "paused"} />
    </Suspense>
  );
}

if(showOnboarding){
  return <OnboardingFlow email={email.trim()} onComplete={()=>navigate("/timeline", {replace:true})} />;
}

return(

<div className="auth-page">
<AuthStage>
  <AuthForm
    key={authMode}
    headingRef={authHeadingRef}
    registering={authMode === "register"}
    email={email}
    onEmailChange={setEmail}
    message={message}
    isNotice={isNotice}
    status={loginStatus}
    onSubmit={submitCredentials}
    onSwitch={switchMode}
    onForgotPassword={()=>navigate("/forgot-password", {state:{recoveryEmail:email.trim()}})}
  />
</AuthStage>

</div>

);

}

export default Login;
