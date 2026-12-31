export const getApiErrorMessage = (error, fallback) => {
  const data = error?.response?.data;

  if(typeof data?.message === "string" && data.message.trim()){
    return data.message;
  }

  if(typeof data?.error === "string" && data.error.trim()){
    return data.error;
  }

  if(error?.response?.status){
    return `${fallback} (HTTP ${error.response.status})`;
  }

  if(error?.request){
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return fallback;
};
