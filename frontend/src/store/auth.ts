/** Session state: who is logged in. Token lives in localStorage so a
 * refresh keeps you signed in (session persistence). */
import { create } from "zustand";
import { api, setUnauthorizedHandler, tokenStore } from "@/lib/api";
import type { Me } from "@/lib/types";
import { useChat } from "./chat";

interface AuthState {
  status: "loading" | "anon" | "authed";
  me: Me | null;
  bootstrap: () => Promise<void>;
  signIn: (token: string, me: Me) => void;
  setMe: (me: Me) => void;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  status: "loading",
  me: null,

  bootstrap: async () => {
    if (!tokenStore.get()) return set({ status: "anon" });
    try {
      const me = await api.me();
      // A user who verified but never set a name resumes onboarding.
      set({ me, status: me.display_name ? "authed" : "anon" });
    } catch {
      tokenStore.clear();
      set({ status: "anon", me: null });
    }
  },

  signIn: (token, me) => {
    tokenStore.set(token);
    set({ me, status: me.display_name ? "authed" : "anon" });
  },

  setMe: (me) => set({ me, status: me.display_name ? "authed" : get().status }),

  logout: async () => {
    try {
      await api.logout();
    } catch {
      /* already logged out server-side */
    }
    tokenStore.clear();
    useChat.getState().reset();
    set({ status: "anon", me: null });
  },
}));

setUnauthorizedHandler(() => {
  if (useAuth.getState().status === "authed") {
    tokenStore.clear();
    useChat.getState().reset();
    useAuth.setState({ status: "anon", me: null });
  }
});
