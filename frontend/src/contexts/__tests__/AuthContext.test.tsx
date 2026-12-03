import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getMeMock, loginUserMock, registerUserMock } = vi.hoisted(() => ({
  getMeMock: vi.fn(),
  loginUserMock: vi.fn(),
  registerUserMock: vi.fn(),
}));
vi.mock("../../services/api", () => ({
  getMe: getMeMock,
  loginUser: loginUserMock,
  registerUser: registerUserMock,
}));

import { AuthProvider, useAuth, type AuthUser } from "../AuthContext";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN_KEY = "sarema:auth_token";

let container: HTMLDivElement;
let root: Root;
let latest: { user: AuthUser | null; token: string | null; loading: boolean; login: Function; register: Function; logout: Function } | null = null;

function Capture() {
  latest = useAuth();
  return null;
}

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AuthProvider>
        <Capture />
      </AuthProvider>
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  getMeMock.mockReset();
  loginUserMock.mockReset();
  registerUserMock.mockReset();
  latest = null;
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
});

describe("AuthProvider on mount", () => {
  it("finishes loading with no user when no token is stored", async () => {
    await mount();
    expect(latest!.loading).toBe(false);
    expect(latest!.user).toBeNull();
    expect(latest!.token).toBeNull();
  });

  it("restores the user from a stored token via getMe", async () => {
    localStorage.setItem(TOKEN_KEY, "stored-token");
    getMeMock.mockResolvedValue({ token: "", username: "learner1", display_name: "Learner" });
    await mount();
    expect(latest!.loading).toBe(false);
    expect(latest!.user).toEqual({ username: "learner1", displayName: "Learner" });
    expect(latest!.token).toBe("stored-token");
  });

  it("clears an invalid stored token when getMe rejects", async () => {
    localStorage.setItem(TOKEN_KEY, "bad-token");
    getMeMock.mockRejectedValue(new Error("401"));
    await mount();
    expect(latest!.loading).toBe(false);
    expect(latest!.user).toBeNull();
    expect(latest!.token).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe("login", () => {
  it("stores the token and sets the user on success", async () => {
    await mount();
    loginUserMock.mockResolvedValue({ token: "new-token", username: "learner1", display_name: "Learner" });
    // the token-state change re-triggers the mount-validation effect, which also calls getMe
    getMeMock.mockResolvedValue({ token: "", username: "learner1", display_name: "Learner" });
    await act(async () => {
      await latest!.login("learner1", "password123");
    });
    expect(latest!.token).toBe("new-token");
    expect(latest!.user).toEqual({ username: "learner1", displayName: "Learner" });
    expect(localStorage.getItem(TOKEN_KEY)).toBe("new-token");
  });

  it("propagates a login failure without setting a user", async () => {
    await mount();
    loginUserMock.mockRejectedValue(new Error("wrong password"));
    await expect(
      act(async () => {
        await latest!.login("learner1", "wrongpw");
      })
    ).rejects.toThrow("wrong password");
    expect(latest!.user).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe("register", () => {
  it("stores the token and sets the user on success", async () => {
    await mount();
    registerUserMock.mockResolvedValue({ token: "new-token", username: "newlearner", display_name: "New Learner" });
    getMeMock.mockResolvedValue({ token: "", username: "newlearner", display_name: "New Learner" });
    await act(async () => {
      await latest!.register("newlearner", "password123", "New Learner");
    });
    expect(latest!.token).toBe("new-token");
    expect(latest!.user).toEqual({ username: "newlearner", displayName: "New Learner" });
  });
});

describe("logout", () => {
  it("clears the token and user", async () => {
    localStorage.setItem(TOKEN_KEY, "stored-token");
    getMeMock.mockResolvedValue({ token: "", username: "learner1", display_name: "Learner" });
    await mount();
    expect(latest!.user).not.toBeNull();

    act(() => {
      latest!.logout();
    });

    expect(latest!.user).toBeNull();
    expect(latest!.token).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe("useAuth outside a provider", () => {
  it("throws a descriptive error", async () => {
    function Bare() {
      useAuth();
      return null;
    }
    const el = document.createElement("div");
    document.body.appendChild(el);
    const r = createRoot(el);
    expect(() => {
      act(() => {
        r.render(<Bare />);
      });
    }).toThrow("useAuth must be used within AuthProvider");
    el.remove();
  });
});
