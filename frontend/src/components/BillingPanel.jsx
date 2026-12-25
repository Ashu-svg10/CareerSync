import React, { useCallback, useEffect, useState } from 'react';
import {
    createBillingOrder,
    fetchBillingUsage,
    verifyBillingPayment,
} from '../services/api';
import { useAuth } from '../context/AuthContext';

const loadRazorpay = () => {
    if (window.Razorpay) return Promise.resolve();

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Could not load Razorpay checkout.'));
        document.body.appendChild(script);
    });
};

const BillingPanel = () => {
    const { user } = useAuth();
    const [usage, setUsage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [checkingOut, setCheckingOut] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const refreshUsage = useCallback(async () => {
        try {
            const data = await fetchBillingUsage();
            setUsage(data);
            setError('');
        } catch (requestError) {
            if (requestError.response?.status !== 401) {
                setError(
                    requestError.response?.data?.detail ||
                    'Could not load your usage and credits.'
                );
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshUsage();
        window.addEventListener('billing:refresh', refreshUsage);
        return () => window.removeEventListener('billing:refresh', refreshUsage);
    }, [refreshUsage]);

    const handlePurchase = async () => {
        setCheckingOut(true);
        setError('');
        setMessage('');

        try {
            const order = await createBillingOrder();
            await loadRazorpay();
            const checkout = new window.Razorpay({
                key: order.key_id,
                amount: order.amount,
                currency: order.currency,
                name: 'CareerPrep.AI',
                description: `${usage.bundle.interviews} interviews + ${usage.bundle.resume_analyses} resume analyses`,
                order_id: order.order_id,
                prefill: { email: user?.email || '' },
                theme: { color: '#c5a059' },
                handler: async (payment) => {
                    try {
                        const result = await verifyBillingPayment(payment);
                        setUsage(result.usage);
                        setMessage('Payment confirmed. Your credits are ready to use.');
                    } catch (verificationError) {
                        setError(
                            verificationError.response?.data?.detail ||
                            'Payment verification failed. Please contact support if you were charged.'
                        );
                    } finally {
                        setCheckingOut(false);
                    }
                },
                modal: {
                    ondismiss: () => setCheckingOut(false),
                },
            });

            checkout.on('payment.failed', (event) => {
                setError(event.error?.description || 'Payment failed. Please try again.');
                setCheckingOut(false);
            });
            checkout.open();
        } catch (checkoutError) {
            setError(
                checkoutError.response?.data?.detail ||
                checkoutError.message ||
                'Could not start checkout. Please try again.'
            );
            setCheckingOut(false);
        }
    };

    return (
        <section className="step-card" aria-label="Usage and billing">
            <span className="step-number">USAGE &amp; CREDITS</span>
            <h2 className="step-title serif-title">Your CareerPrep.AI package</h2>
            {loading ? (
                <p style={{ color: 'var(--text-muted)' }}>Loading your credits...</p>
            ) : usage ? (
                <>
                    <p style={{ color: 'var(--text-muted)', lineHeight: 1.7 }}>
                        {usage.free_uses_remaining} shared free use{usage.free_uses_remaining === 1 ? '' : 's'} remaining
                        {' · '}{usage.interview_credits} interview credits
                        {' · '}{usage.resume_credits} resume analysis credits
                    </p>
                    <p style={{ color: 'var(--text-muted)', marginTop: '8px', lineHeight: 1.7 }}>
                        One-time package: {usage.bundle.interviews} interviews + {usage.bundle.resume_analyses} resume analyses for ₹{usage.price_inr}.
                    </p>
                    {usage.checkout_enabled ? (
                        <button
                            type="button"
                            onClick={handlePurchase}
                            disabled={checkingOut}
                            className="pill-button"
                            style={{ marginTop: '16px' }}
                        >
                            {checkingOut ? 'OPENING CHECKOUT...' : `BUY PACKAGE · ₹${usage.price_inr}`}
                        </button>
                    ) : (
                        <p role="status" style={{ color: 'var(--text-muted)', marginTop: '16px' }}>
                            Payments are not configured yet. Add the Razorpay credentials on the backend to enable checkout.
                        </p>
                    )}
                </>
            ) : null}
            {error && <p role="alert" style={{ color: '#ef4444', marginTop: '12px' }}>{error}</p>}
            {message && <p role="status" style={{ color: 'var(--primary)', marginTop: '12px' }}>{message}</p>}
        </section>
    );
};

export default BillingPanel;
