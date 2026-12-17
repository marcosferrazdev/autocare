'use client';

import LoginVerification from "@/components/LoginVerification";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema } from '@/lib/validations';
import { useAuth } from '@/components/providers/auth-provider';
import { RodaNexoLogo } from '@/components/logo';
import { Car, Loader2, AlertCircle } from 'lucide-react';
import { z } from 'zod';

type LoginFormValues = z.infer<typeof LoginSchema>;

function GoogleLogo() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [verification, setVerification] = useState(0);
  const [googleError, setGoogleError] = useState(false);
  useEffect(() => {
    setGoogleError(new URLSearchParams(window.location.search).get("google") === "verificacao");
  }, []);

  const {
    register: registerField,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    try {
      setError(null);
      setSubmitting(true);
      await login(data.email, data.password, captchaToken);
    } catch (err: any) {
      setError(err.message || 'Erro ao efetuar login. Verifique suas credenciais.');
    } finally {
      setCaptchaToken("");
      setVerification((value) => value + 1);
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 items-center justify-center p-6">
      {/* Logo */}
      <RodaNexoLogo size="lg" href="/" className="mb-8" />

      {/* Card */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl shadow-slate-100 max-w-md w-full p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Bem-vindo de volta</h1>
          <p className="text-slate-500 text-sm mt-1">Acesse sua conta para gerenciar seus veículos.</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-md border border-red-100 flex gap-2.5 items-start text-sm">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* E-mail */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5" htmlFor="email">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              className="w-full bg-white border border-slate-200 rounded-md px-4 py-3 text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-slate-950 placeholder:text-slate-400"
              placeholder="seuemail@exemplo.com"
              {...registerField('email')}
            />
            {errors.email && (
              <p className="text-red-600 text-xs mt-1.5 font-medium">{errors.email.message}</p>
            )}
          </div>

          {/* Senha */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5" htmlFor="password">
              Senha
            </label>
            <input
              id="password"
              type="password"
              className="w-full bg-white border border-slate-200 rounded-md px-4 py-3 text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-slate-950 placeholder:text-slate-400"
              placeholder="Sua senha secreta"
              {...registerField('password')}
            />
            {errors.password && (
              <p className="text-red-600 text-xs mt-1.5 font-medium">{errors.password.message}</p>
            )}
          </div>

          {/* Botão Entrar */}
          <LoginVerification key={verification} onToken={setCaptchaToken} />
          <button
            type="submit"
            disabled={submitting || !captchaToken}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-md shadow-lg hover:shadow-xl disabled:bg-blue-400 transition-all flex items-center justify-center gap-2 mt-2"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Entrando...</span>
              </>
            ) : (
              <span>Entrar na Conta</span>
            )}
          </button>
        </form>
        {googleError && <p role="alert">Conclua a verificação para entrar com o Google.</p>}
        <form action="/api/auth/google/entrar" method="post">
          <input type="hidden" name="captchaToken" value={captchaToken} />
          <button type="submit" disabled={submitting || !captchaToken} className="disabled:opacity-60 mt-4 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#747775] bg-white px-3 text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3] transition-colors hover:bg-slate-50">
            <GoogleLogo />
            Continuar com Google
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-100 text-center">
          <p className="text-slate-500 text-sm">
            Novos cadastros estão temporariamente fechados.{' '}
            <Link href="/" className="text-blue-600 hover:underline font-semibold">
              Página inicial
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
