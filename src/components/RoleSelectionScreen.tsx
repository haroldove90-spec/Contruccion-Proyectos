import React, { useState } from 'react';
import { useCOD } from '../context/CODContext';
import { BrandLogo } from './BrandLogo';
import { Lock, User, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';

export const RoleSelectionScreen: React.FC = () => {
  const { login, setActiveModule } = useCOD();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setError(null);
    setIsLoggingIn(true);
    try {
      const res = await login(username, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setActiveModule('cdo_resumen');
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center px-4 py-8 sm:p-10">
      {/* Unencapsulated Full-Size Official Logo */}
      <div className="mb-8 sm:mb-10 flex flex-col items-center justify-center w-full max-w-lg">
        <BrandLogo size="xl" />
      </div>

      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#08264A] via-[#0166FE] to-[#00ABD0]" />

        <div className="p-6 sm:p-8">
          <div className="text-center mb-6">
            <h1 className="text-xl sm:text-2xl font-black text-[#08264A] tracking-tight">
              Acceso al Sistema
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              CDO LT - Control de proyectos · Roles{' '}
              <span className="font-bold text-[#08264A]">Admin</span> y{' '}
              <span className="font-bold text-[#08264A]">Administración</span>
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#08264A] mb-1.5">
                Usuario
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  required
                  disabled={isLoggingIn}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ingresa tu usuario"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-medium text-black disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#08264A] mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  disabled={isLoggingIn}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-medium text-black disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#08264A] cursor-pointer p-1"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#08264A] hover:bg-[#0166FE] active:bg-black disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              <span>{isLoggingIn ? 'Verificando acceso en Supabase...' : 'Iniciar Sesión'}</span>
              <ArrowRight className="w-4 h-4 text-[#00ABD0]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
