import { useSyncExternalStore } from "react";

/**
 * Which face the avatar uses. The default is Dhruv; ?avatar=<name> picks
 * another one listed here (and in avatar/ditto_app.py AVATARS, which Ditto
 * animates). Each extra avatar's poster and idle loop live in
 * public/avatar/<name>/, made by `modal run ditto_app.py --avatar <name>`.
 */
export const AVATARS = ["bakugo"] as const;
export type AvatarName = "dhruv" | (typeof AVATARS)[number];

/** The avatar this page asked for. Reads the URL, so browser-only. */
export function avatarName(): AvatarName {
  if (typeof window === "undefined") return "dhruv";
  const name = new URLSearchParams(window.location.search).get("avatar");
  return (AVATARS as readonly string[]).includes(name ?? "") ? (name as AvatarName) : "dhruv";
}

/** Path of one of the avatar's files: poster.png, idle.mp4 or frames.bin. */
export function avatarAsset(file: string, name: AvatarName = avatarName()): string {
  return name === "dhruv" ? `/avatar/${file}` : `/avatar/${name}/${file}`;
}

const noSubscribe = () => () => {};

/**
 * avatarName() for components. The server render always uses the default,
 * and the browser switches after hydration, so the two never disagree.
 */
export function useAvatarName(): AvatarName {
  return useSyncExternalStore(noSubscribe, avatarName, () => "dhruv");
}
