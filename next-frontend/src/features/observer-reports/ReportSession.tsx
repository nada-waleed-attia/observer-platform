"use client";

// EDIT BY NADA: One shared page-scoped session state; Express remains the authority for cookies and permissions.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { readReportSession, type SessionUser } from "./report-api";
type State = { user: SessionUser | null; loading: boolean; error: string; retry: () => void };
const Context = createContext<State | null>(null);
export function ReportSessionProvider({ children }: { children: ReactNode }) {
  const [user,setUser] = useState<SessionUser | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  const retry = useCallback(()=>{setLoading(true);setError("");setUser(null);setRevision(value=>value+1);},[]);
  useEffect(()=>{
    let active=true;
    readReportSession(revision>0).then(data=>{if(active){setUser(data.user);setError("");}})
      .catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"Session information is unavailable.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[revision]);
  return <Context.Provider value={{user,loading,error,retry}}>{children}</Context.Provider>;
}
export function useReportSession() {
  const state=useContext(Context);
  if(!state)throw new Error("Report session provider is required.");
  return state;
}
