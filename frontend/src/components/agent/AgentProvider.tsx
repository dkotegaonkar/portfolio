"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useAgent } from "@/components/avatar/useAgent";

type AgentContextValue = ReturnType<typeof useAgent>;

const AgentContext = createContext<AgentContextValue | null>(null);

/**
 * One conversation for the whole page. The hero pane, the docked mini player,
 * the status bar and the command palette all read and drive the same session,
 * so starting a call from anywhere never opens a second microphone.
 */
export function AgentProvider({ children }: { children: ReactNode }) {
  // Flow (2): the one agent (state, transcript, video stream, start, stop) shared by the whole site.
  const agent = useAgent();
  return (
    <AgentContext.Provider value={agent}>{children}</AgentContext.Provider>
  );
}

export function useAgentContext(): AgentContextValue {
  const value = useContext(AgentContext);
  if (!value) throw new Error("useAgentContext needs an <AgentProvider>");
  return value;
}