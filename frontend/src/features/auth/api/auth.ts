export type CurrentUser = {
  id: number;
  displayName: string;
  email: string;
  platformAdmin: boolean;
  /** The one admin who adds and removes the other admins. */
  owner: boolean;
  organizationNames: string[];
  /** The profile photo and how it is framed, or null: initials are shown. */
  avatar: Avatar | null;
};

/**
 * How a profile photo sits in its round frame. Lengths are in frame widths, so it looks the same at any size.
 * x, y: the photo's centre from the frame's centre. zoom: 1 just covers the frame. rotate: degrees. aspect: width / height.
 * brightness, contrast, saturation: -100 to 100, 0 is unchanged.
 */
export type AvatarFrame = {
  x: number; y: number; zoom: number; rotate: number; flipX: boolean; flipY: boolean; aspect: number;
  filter: AvatarFilter; brightness: number; contrast: number; saturation: number;
};
export type AvatarFilter = "original" | "studio" | "spotlight" | "prime" | "classic" | "edge" | "luminate" | "mono";
export type Avatar = { url: string; frame: AvatarFrame };

type CsrfResponse = {
  headerName: string;
  token: string;
};

export async function login(email: string, password: string): Promise<void> {
  const csrfResponse = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
  });

  if (!csrfResponse.ok) {
    throw new Error("Failed to prepare login.");
  }

  const csrf: CsrfResponse = await csrfResponse.json();

  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      [csrf.headerName]: csrf.token,
    },
    body: new URLSearchParams({
      email: email.trim(),
      password,
    }),
  });

  if (response.status === 429) {
    throw new Error("Too many sign-in attempts. Wait 15 minutes and try again.");
  }

  if (response.status === 401) {
    throw new Error("Wrong email or password.");
  }

  if (response.status !== 204) {
    throw new Error("Login failed.");
  }
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Failed to load user data.");
  }

  return response.json();
}

export async function logout(): Promise<void> {
  const csrfResponse = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
  });

  if (!csrfResponse.ok) {
    throw new Error("Failed to prepare logout.");
  }

  const csrf: CsrfResponse = await csrfResponse.json();

  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      [csrf.headerName]: csrf.token,
    },
  });

  if (response.status !== 204) {
    throw new Error("Logout failed.");
  }
}

async function csrfHeaders(): Promise<Record<string, string>> {
  const response = await fetch("/api/auth/csrf", { credentials: "same-origin" });
  if (!response.ok) throw new Error("Could not reach the server. Please try again.");
  const csrf: CsrfResponse = await response.json();
  return { [csrf.headerName]: csrf.token };
}

async function avatarCall(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, credentials: "same-origin", headers: { ...(await csrfHeaders()), ...(init.headers as Record<string, string> | undefined) } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(body?.message ?? "Your photo could not be saved. Please try again.");
  }
  return response;
}

/** A new profile photo (already made smaller); it starts centred. `aspect` is its width over its height. */
export async function uploadAvatar(image: Blob, aspect: number): Promise<Avatar> {
  return (await avatarCall(`/api/account/avatar?aspect=${aspect}`, { method: "PUT", headers: { "Content-Type": image.type || "image/jpeg" }, body: image })).json();
}

/** Where the photo sits in its frame, and how it looks. */
export async function saveAvatarFrame(frame: AvatarFrame): Promise<Avatar> {
  return (await avatarCall("/api/account/avatar/frame", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(frame) })).json();
}

export async function removeAvatar(): Promise<void> {
  await avatarCall("/api/account/avatar", { method: "DELETE" });
}
