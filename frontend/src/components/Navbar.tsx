import React from 'react';
import { CloudUpload, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();

  return (
    <nav className="w-full bg-[#020202]/80 backdrop-blur-md sticky top-0 z-50 border-b border-white/[0.04]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-22 flex items-center justify-between">
        <Link to={user ? "/dashboard" : "/"} className="flex items-center gap-3.5 group">
          <div className="w-11 h-11 bg-gradient-to-r from-primary to-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/10 transform group-hover:scale-105 transition-transform duration-200">
            <CloudUpload size={26} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col">
            <span className="text-xl sm:text-2xl font-black tracking-tight text-white">
              DRIVE<span className="text-primary">SHIFT</span>
            </span>
            <span className="text-[8px] font-mono tracking-widest text-gray-500 uppercase -mt-1">by Valyrian Minds</span>
          </div>
        </Link>
        <div className="flex items-center gap-8">
          {user ? (
            <div className="flex items-center gap-5">
              <Link to="/dashboard" className="text-gray-300 hover:text-white transition-colors font-semibold mr-2 text-base tracking-wide">
                Dashboard
              </Link>
              <div className="flex items-center gap-3 bg-white/[0.02] border border-white/[0.06] rounded-full py-2 pl-3 pr-5">
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name || user.email}
                    className="w-8 h-8 rounded-full object-cover border border-white/20 shadow-sm"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-500/20 text-primary flex items-center justify-center font-bold text-sm">
                    {(user.name || user.email || '?')[0].toUpperCase()}
                  </div>
                )}
                <span className="text-base font-semibold text-gray-200 max-w-[120px] sm:max-w-[200px] truncate">
                  {user.name || user.email}
                </span>
              </div>
              <button
                onClick={logout}
                className="inline-flex items-center gap-2.5 text-gray-300 hover:text-red-400 px-4 py-2.5 rounded-full hover:bg-red-500/10 font-semibold transition-all text-base"
                title="Log out"
              >
                <LogOut size={20} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <>
              <div className="hidden sm:flex items-center gap-8 text-base">
                <a href="#" className="text-gray-400 hover:text-white transition-colors font-semibold">How it works</a>
                <a href="#" className="text-gray-400 hover:text-white transition-colors font-semibold">Security</a>
              </div>
              <Link to="/login" className="bg-primary hover:bg-blue-600 text-white px-7 py-3 rounded-xl font-semibold transition-all shadow-md shadow-blue-500/10 hover:scale-[1.02] active:scale-[0.98] text-base">
                Login
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};
