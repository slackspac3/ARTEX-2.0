import { createRoot } from "react-dom/client"
import "./reset.css"
import {Workspace} from "../web/src/app/assurance/engagements/workspace"

const root=createRoot(document.getElementById("root")!)
async function request<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch("/api/assurance/"+path,{...init,cache:"no-store",credentials:"same-origin",redirect:"error"})
 if(!response.ok){
  if(response.status===401)window.location.replace("/")
  throw Object.assign(new Error("Request failed"),{status:response.status})
 }
 return response.status===204?undefined as T:response.json()
}
async function main(){
 const access=await request<Parameters<typeof Workspace>[0]["access"]>("access")
 if(!access.authenticated){
  root.render(<main className="ew-gate"><h1>Red Team Workspaces</h1>
   {location.search.includes("signin=denied")&&<p role="alert">Sign-in was denied. Check your assigned workspace role and required authentication context.</p>}
   <a href="/api/assurance/start">Sign In With Microsoft</a></main>)
  return
 }
 if(!["Local","Reviewer","Publisher"].includes(access.role)){
  root.render(<main className="ew-gate"><h1>Reporting Access Required</h1><p>Use a Reviewer or Publisher account.</p><button onClick={async()=>{await request("logout",{method:"POST"});window.location.replace("/")}}>Sign Out</button></main>)
  return
 }
 if(access.managed){
  const remaining=Date.parse(access.expires??"")-Date.now()
  if(!Number.isFinite(remaining)||remaining<=0)throw new Error("Invalid session")
  setTimeout(()=>{root.unmount();window.location.replace("/")},remaining)
 }
 root.render(<Workspace access={access} request={request} standalone/>)
}
window.addEventListener("pageshow",e=>{if(e.persisted)window.location.reload()})
main().catch(()=>root.render(<main className="ew-gate"><h1>Reporting Unavailable</h1><p>Check the reporting service and your sign-in settings.</p><a href="/">Try Again</a></main>))
