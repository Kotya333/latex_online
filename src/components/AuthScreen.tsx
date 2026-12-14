"use client";

import React, { useState } from "react";
import { LogIn, UserPlus, Eye, EyeOff, Loader2, AlertTriangle, Hash } from "lucide-react";
import { AuthUser } from "@/lib/types";

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  /** Optional hint shown when the user tried to open a room before logging in */
  pendingRoomCode?: string;
}

export default function AuthScreen({ onAuthenticated, pendingRoomCode }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError(null);

    if (!username.trim() || !password) {
      setError("Please fill in both fields.");
      return;
    }

    setIsBusy(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.user) {
        setError(data?.error || "Something went wrong. Please try again.");
        return;
      }

      onAuthenticated(data.user as AuthUser);
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#0a0a0a] p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 text-neutral-950 font-bold font-mono text-xl tracking-tighter shadow-lg">
            T<span className="text-neutral-500">X</span>
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            TeXSpace
          </h1>
          <p className="mt-1 text-xs text-neutral-500">
            Collaborative LaTeX editor — sign in to continue
          </p>
        </div>

        {pendingRoomCode && (
          <div className="mb-4 flex items-center space-x-2 rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-[11px] text-neutral-300">
            <Hash className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
            <span>
              Sign in to open room{" "}
              <span className="font-mono text-white">{pendingRoomCode}</span>
            </span>
          </div>
        )}

        <form
          onSubmit={submit}
          className="rounded-xl border border-neutral-800 bg-[#141414] p-5 shadow-2xl"
        >
          {/* Tabs */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-neutral-900 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex items-center justify-center space-x-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                mode === "login"
                  ? "bg-neutral-800 text-white shadow-sm"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex items-center justify-center space-x-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                mode === "register"
                  ? "bg-neutral-800 text-white shadow-sm"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create account</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] text-neutral-400">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                placeholder="e.g. euler"
                className="h-9 w-full rounded-md border border-neutral-800 bg-[#0a0a0a] px-3 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-neutral-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-neutral-400">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={mode === "register" ? "At least 6 characters" : "••••••••"}
                  className="h-9 w-full rounded-md border border-neutral-800 bg-[#0a0a0a] px-3 pr-9 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-neutral-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-500 hover:text-neutral-300"
                  tabIndex={-1}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-3 flex items-start space-x-2 rounded-md border border-red-900/50 bg-red-950/30 px-3 py-2 text-[11px] text-red-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="mt-4 flex h-9 w-full items-center justify-center space-x-2 rounded-md bg-white text-sm font-semibold text-black transition-all hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === "login" ? (
              <LogIn className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>
              {isBusy
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                ? "Sign in"
                : "Create account"}
            </span>
          </button>

          <p className="mt-4 text-center text-[11px] text-neutral-500">
            {mode === "login" ? (
              <>
                No account yet?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className="text-neutral-300 underline underline-offset-2 hover:text-white"
                >
                  Create one
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className="text-neutral-300 underline underline-offset-2 hover:text-white"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </form>

        <p className="mt-6 text-center text-[10px] text-neutral-600">
          Cursor colors and usernames are shown to collaborators in real time.
        </p>
      </div>
    </div>
  );
}
