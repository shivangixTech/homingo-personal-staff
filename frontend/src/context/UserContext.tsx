import React, { createContext, useContext, useEffect, useState } from 'react';
import type { UserProfile } from '../types';
import { MOCK_USER } from '../data/mockData';

interface UserContextType {
  profile: UserProfile;
  updateProfile: (updated: Partial<UserProfile>) => void;
  salutation: string;
  detectedTimezone: string;
  currentTimeFormatted: string;
  currentDateFormatted: string;
}

// localStorage can throw (private mode, blocked storage); never let that crash the app.
const safeStorage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore
    }
  },
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Detect system timezone dynamically
  const detectedTimezone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'UTC';

  const defaultProfile: UserProfile = { ...MOCK_USER, timezone: detectedTimezone };


  const [profile, setProfile] = useState<UserProfile>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeStorage.get('homingo_user_profile_v2');
      if (saved) {
        try {
          return { ...defaultProfile, ...JSON.parse(saved) };
        } catch {
          // ignore error
        }
      }
    }
    return defaultProfile;
  });

  const [currentDate, setCurrentDate] = useState(() => new Date());

  // Update clock every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => setCurrentDate(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const updateProfile = (updated: Partial<UserProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...updated };
      safeStorage.set('homingo_user_profile_v2', JSON.stringify(next));
      return next;
    });
  };

  // Dynamic time-of-day greeting
  const hour = currentDate.getHours();
  const salutation =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const currentTimeFormatted = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(currentDate);

  const currentDateFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(currentDate);

  return (
    <UserContext.Provider
      value={{
        profile,
        updateProfile,
        salutation,
        detectedTimezone,
        currentTimeFormatted,
        currentDateFormatted,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components -- hook lives next to its provider
export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
};
