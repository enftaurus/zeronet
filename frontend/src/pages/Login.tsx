import React from 'react';
import { GoogleLoginButton } from '../components/GoogleLoginButton';
import { motion } from 'framer-motion';
import { CloudUpload } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Login: React.FC = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#020202] text-gray-100 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans">
      {/* Grid Overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.01)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.01)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

      {/* Background decoration glows */}
      <div className="absolute top-1/4 left-1/4 w-[450px] h-[450px] bg-blue-500/5 rounded-full filter blur-[100px] opacity-70 animate-pulse pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-[450px] h-[450px] bg-[#ff4500]/5 rounded-full filter blur-[100px] opacity-40 animate-pulse pointer-events-none"></div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="max-w-xl w-full space-y-10 bg-white/[0.01] border border-white/[0.05] p-12 rounded-3xl shadow-2xl backdrop-blur-md relative z-10"
      >
        <div className="text-center space-y-6">
          <Link to="/" className="inline-block">
            <div className="w-20 h-20 bg-gradient-to-r from-primary to-blue-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-xl shadow-blue-500/10 transform hover:scale-105 transition-transform duration-200">
              <CloudUpload size={40} strokeWidth={2.5} />
            </div>
          </Link>
          <div className="space-y-3">
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              Connect Your Source Account
            </h2>
            <p className="text-gray-400 text-base sm:text-lg leading-relaxed">
              Authenticate the Google Drive account that you wish to migrate files from.
            </p>
          </div>
        </div>

        <div className="mt-10 space-y-6">
          <div className="p-1 bg-white/[0.02] border border-white/[0.04] rounded-2xl">
            <GoogleLoginButton />
          </div>
          <p className="text-center text-sm text-gray-500">
            Secure connection via Google OAuth. We never access your password.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
