import { create } from 'zustand';
import api from '../api/http';
import type { User } from '../types/models';

interface AuthState {
    user: User | null;
    token: string | null;
    loading: boolean;
    login: (phone: string, password: string) => Promise<void>;
    logout: () => void;
    loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    token: localStorage.getItem('access_token'),
    loading: true,

    login: async (phone: string, password: string) => {
        const res = await api.post('/auth/login', { phone, password });
        localStorage.setItem('access_token', res.data.access_token);
        localStorage.setItem('refresh_token', res.data.refresh_token);
        set({ token: res.data.access_token });
        const me = await api.get('/auth/me');
        set({ user: me.data, loading: false });
    },

    logout: () => {
        localStorage.clear();
        set({ user: null, token: null });
        window.location.href = '/login';
    },

    loadUser: async () => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            set({ loading: false });
            return;
        }
        try {
            const me = await api.get('/auth/me');
            set({ user: me.data, token, loading: false });
        } catch {
            set({ user: null, token: null, loading: false });
            localStorage.clear();
        }
    },
}));
