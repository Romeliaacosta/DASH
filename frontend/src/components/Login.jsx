// Login page — handles email/password auth via Firebase,
// a "forgot password" flow, and demo access buttons for testing.
import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Form, Input, Button, Alert, Modal } from 'antd';
import { MailOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../contexts/AuthContext';
import './Login.css';

const Login = () => {
    // All hooks must be declared before any early return (React rules of hooks)
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [forgotModalOpen, setForgotModalOpen] = useState(false);
    const [resetLoading, setResetLoading] = useState(false);
    const [resetMessage, setResetMessage] = useState({ type: '', text: '' });
    // Separate Form instance so forgot-password fields stay independent from login form
    const [forgotForm] = Form.useForm();
    const { user, login, resetPassword, demoLogin } = useAuth();
    const navigate = useNavigate();

    // If already authenticated, skip the login form entirely
    if (user) {
        return <Navigate to="/dashboard" replace />;
    }

    const handleSubmit = async (values) => {
        setError('');
        setLoading(true);
        try {
            await login(values.email, values.password);
            navigate('/dashboard');
        } catch (err) {
            // Firebase returns specific error codes — map to user-friendly messages
            switch (err.code) {
                case 'auth/invalid-credential':
                case 'auth/wrong-password':
                case 'auth/user-not-found':
                    setError('Invalid email or password.');
                    break;
                case 'auth/too-many-requests':
                    setError('Too many failed attempts. Please try again later.');
                    break;
                default:
                    setError('Failed to sign in. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    // Demo buttons — bypass Firebase auth and set a mock user with the selected role
    const handleDemoLogin = (role) => {
        demoLogin(role);
        navigate('/dashboard');
    };

    const handleForgotPassword = async (values) => {
        setResetLoading(true);
        setResetMessage({ type: '', text: '' });
        try {
            await resetPassword(values.email);
            setResetMessage({ type: 'success', text: 'Password reset email sent! Check your inbox.' });
            forgotForm.resetFields();
        } catch (err) {
            switch (err.code) {
                case 'auth/user-not-found':
                    setResetMessage({ type: 'error', text: 'No account found with this email.' });
                    break;
                case 'auth/invalid-email':
                    setResetMessage({ type: 'error', text: 'Please enter a valid email address.' });
                    break;
                case 'auth/too-many-requests':
                    setResetMessage({ type: 'error', text: 'Too many attempts. Please try again later.' });
                    break;
                default:
                    setResetMessage({ type: 'error', text: 'Failed to send reset email. Please try again.' });
            }
        } finally {
            setResetLoading(false);
        }
    };

    return (
        <div className="login-page">
            <div className="login-card">
                <h1 className="login-title">DASH</h1>
                <p className="login-subtitle">Departmental Admin System Hub</p>

                {error && (
                    <Alert
                        message={error}
                        type="error"
                        showIcon
                        closable
                        onClose={() => setError('')}
                        style={{ marginBottom: 24 }}
                    />
                )}

                <Form
                    name="login"
                    onFinish={handleSubmit}
                    layout="vertical"
                    size="large"
                >
                    <Form.Item
                        name="email"
                        label={<span className="form-label">Email</span>}
                        rules={[
                            { required: true, message: 'Please enter your email' },
                            { type: 'email', message: 'Please enter a valid email' },
                        ]}
                    >
                        <Input
                            prefix={<MailOutlined />}
                            placeholder="you@university.edu"
                            autoComplete="email"
                        />
                    </Form.Item>

                    <Form.Item
                        name="password"
                        label={<span className="form-label">Password</span>}
                        rules={[
                            { required: true, message: 'Please enter your password' },
                        ]}
                    >
                        <Input.Password
                            prefix={<LockOutlined />}
                            placeholder="Enter your password"
                            autoComplete="current-password"
                        />
                    </Form.Item>

                    <Form.Item>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={loading}
                            block
                            className="login-button"
                        >
                            Sign In
                        </Button>
                    </Form.Item>
                </Form>

                <div className="forgot-password-link">
                    <Button
                        type="link"
                        onClick={() => {
                            setForgotModalOpen(true);
                            setResetMessage({ type: '', text: '' });
                        }}
                        style={{ padding: 0, fontSize: 13 }}
                    >
                        Forgot Password?
                    </Button>
                </div>

                <div className="login-demo">
                    <div className="login-demo-label">Demo Access (Testing Only)</div>
                    <div className="demo-btns">
                        <button
                            className="demo-btn"
                            onClick={() => handleDemoLogin('admin')}
                        >
                            Administrator
                        </button>
                        <button
                            className="demo-btn"
                            onClick={() => handleDemoLogin('front_desk')}
                        >
                            Front Desk
                        </button>
                        <button
                            className="demo-btn"
                            onClick={() => handleDemoLogin('faculty')}
                        >
                            Faculty
                        </button>
                        <button
                            className="demo-btn"
                            onClick={() => handleDemoLogin('new_hire')}
                        >
                            New Hire
                        </button>
                    </div>
                </div>
            </div>

            <Modal
                title="Reset Password"
                open={forgotModalOpen}
                onCancel={() => {
                    setForgotModalOpen(false);
                    setResetMessage({ type: '', text: '' });
                    forgotForm.resetFields();
                }}
                footer={null}
            >
                <p style={{ marginBottom: 16, color: '#94a3b8' }}>
                    Enter your email address and we'll send you a link to reset your password.
                </p>

                {resetMessage.text && (
                    <Alert
                        message={resetMessage.text}
                        type={resetMessage.type}
                        showIcon
                        closable
                        onClose={() => setResetMessage({ type: '', text: '' })}
                        style={{ marginBottom: 16 }}
                    />
                )}

                <Form form={forgotForm} layout="vertical" onFinish={handleForgotPassword}>
                    <Form.Item
                        name="email"
                        label={<span className="form-label">Email</span>}
                        rules={[
                            { required: true, message: 'Please enter your email' },
                            { type: 'email', message: 'Please enter a valid email' },
                        ]}
                    >
                        <Input
                            prefix={<MailOutlined />}
                            placeholder="you@university.edu"
                            autoComplete="email"
                        />
                    </Form.Item>
                    <Form.Item>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={resetLoading}
                            block
                            className="login-button"
                        >
                            Send Reset Link
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default Login;
