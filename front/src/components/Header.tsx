import { useState, useRef, useEffect } from 'react';
import { Bell, User, Settings, Lock, LogOut, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface HeaderProps {
  title: string;
  onToggleSidebar: () => void;
}

export function Header({ title, onToggleSidebar }: HeaderProps) {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsProfileOpen(false);
    await logout();
    navigate('/login');
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-14 bg-white border-b border-[#E5E7EB] flex items-center justify-between px-6">
      <div className="flex items-center gap-4">
        <button
          onClick={onToggleSidebar}
          className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-gray-800 font-semibold text-lg">{title}</h1>
      </div>
      <div className="flex items-center space-x-4">
        <button className="relative p-2 text-gray-500 hover:text-gray-700 transition-colors">
          <Bell className="h-5 w-5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-red-500 rounded-full"></span>
        </button>

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <div className="h-8 w-8 rounded-full bg-[#4F6AF0] flex items-center justify-center text-white text-sm font-medium">
              {user?.initials ?? 'JA'}
            </div>
            <div className="text-left hidden md:block">
              <p className="text-sm font-medium text-gray-900">{user?.name ?? 'John Admin'}</p>
              <p className="text-xs text-gray-500">{user?.role ?? 'Super Admin'}</p>
            </div>
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-2xl border border-gray-200 py-2 z-50 animate-slideIn">
              <div className="px-4 py-3 border-b border-gray-200">
                <p className="text-sm font-medium text-gray-900">{user?.name ?? 'John Admin'}</p>
                <p className="text-xs text-gray-500">{user?.email ?? 'john.admin@orderflow.sg'}</p>
              </div>

              <div className="py-1">
                <button
                  onClick={() => { setIsProfileOpen(false); navigate('/profile'); }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <div className="p-1.5 rounded-lg bg-blue-50">
                    <User className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium">My Profile</div>
                    <div className="text-xs text-gray-500">View and edit profile</div>
                  </div>
                </button>

                <button
                  onClick={() => { setIsProfileOpen(false); navigate('/account-settings'); }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <div className="p-1.5 rounded-lg bg-slate-50">
                    <Settings className="h-4 w-4 text-slate-600" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium">Account Settings</div>
                    <div className="text-xs text-gray-500">Manage preferences</div>
                  </div>
                </button>

                <button
                  onClick={() => { setIsProfileOpen(false); navigate('/change-password'); }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <div className="p-1.5 rounded-lg bg-amber-50">
                    <Lock className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium">Change Password</div>
                    <div className="text-xs text-gray-500">Update your password</div>
                  </div>
                </button>
              </div>

              <div className="border-t border-gray-200 mt-1 pt-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  <div className="p-1.5 rounded-lg bg-red-50">
                    <LogOut className="h-4 w-4 text-red-600" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium">Sign Out</div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
