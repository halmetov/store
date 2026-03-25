import { create } from 'zustand';
import type { CartItem } from '../types/models';

const CART_KEY = 'pos_cart';
const CART_TS_KEY = 'pos_cart_ts';
const CART_TTL = 10 * 60 * 1000; // 10 minutes

function loadFromLS(): CartItem[] {
    try {
        const ts = localStorage.getItem(CART_TS_KEY);
        if (ts && Date.now() - Number(ts) > CART_TTL) {
            localStorage.removeItem(CART_KEY);
            localStorage.removeItem(CART_TS_KEY);
            return [];
        }
        const raw = localStorage.getItem(CART_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function saveToLS(items: CartItem[]) {
    try {
        if (items.length === 0) {
            localStorage.removeItem(CART_KEY);
            localStorage.removeItem(CART_TS_KEY);
        } else {
            localStorage.setItem(CART_KEY, JSON.stringify(items));
            localStorage.setItem(CART_TS_KEY, String(Date.now()));
        }
    } catch { /* ignore */ }
}

interface CartState {
    items: CartItem[];
    addItem: (item: CartItem) => void;
    removeItem: (productId: number) => void;
    updateQty: (productId: number, qty: number) => void;
    clear: () => void;
    total: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
    items: loadFromLS(),

    addItem: (item: CartItem) => {
        const items = get().items;
        const existing = items.find((i) => i.product_id === item.product_id);
        let newItems;
        if (existing) {
            newItems = items.map((i) =>
                i.product_id === item.product_id
                    ? { ...i, qty: i.qty + item.qty, total: (i.qty + item.qty) * i.price }
                    : i
            );
        } else {
            newItems = [...items, item];
        }
        saveToLS(newItems);
        set({ items: newItems });
    },

    removeItem: (productId: number) => {
        const newItems = get().items.filter((i) => i.product_id !== productId);
        saveToLS(newItems);
        set({ items: newItems });
    },

    updateQty: (productId: number, qty: number) => {
        const newItems = get().items.map((i) =>
            i.product_id === productId ? { ...i, qty, total: qty * i.price } : i
        );
        saveToLS(newItems);
        set({ items: newItems });
    },

    clear: () => {
        saveToLS([]);
        set({ items: [] });
    },

    total: () => get().items.reduce((sum, i) => sum + i.total, 0),
}));
