import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { Boxes } from 'lucide-react';

export default function LoginPage() {
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuthStore();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(phone, password);
            navigate('/');
        } catch {
            setError('Неверный логин или пароль');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
            <form className="login-card" onSubmit={handleSubmit}>
                <div className="login-icon">
                    <Boxes size={26} />
                </div>
                <div className="login-title">Вход в систему</div>
                <div className="login-subtitle">Управление складом и продажами</div>

                {error && (
                    <div style={{
                        color: 'var(--danger)',
                        fontSize: 13,
                        marginBottom: 16,
                        textAlign: 'center',
                        background: 'var(--danger-light)',
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-sm)',
                    }}>
                        {error}
                    </div>
                )}

                <div className="form-group">
                    <label>Телефон / Логин</label>
                    <input
                        className="form-control"
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Введите логин"
                        required
                    />
                </div>

                <div className="form-group">
                    <label>Пароль</label>
                    <input
                        className="form-control"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Введите пароль"
                        required
                    />
                </div>

                <button className="btn btn-primary btn-block" disabled={loading} type="submit"
                    style={{ padding: '11px 20px', fontSize: 14 }}>
                    {loading ? 'Вход...' : 'Войти'}
                </button>

                <div style={{ textAlign: 'center', marginTop: 20, fontSize: 11, color: 'var(--gray-400)' }}>
                    Made by IThub
                </div>
            </form>
        </div>
    );
}
