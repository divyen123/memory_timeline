import { Navigate, Outlet, useLocation } from "react-router-dom";
import { canOpenStartupRoute } from "../startupPrivacy";

export default function StartupGate({status}){
  const location = useLocation();
  if(status === "checking"){
    return <div className="route-loading" role="status">Loading...</div>;
  }
  if(!canOpenStartupRoute(status, location.pathname, location.state?.fromStartup)){
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}
