import React from 'react';
import BillingPanel from '../components/BillingPanel';

const Billing = () => {
    return (
        <div className="analyzer-wrapper" style={{ maxWidth: '700px', margin: '40px auto', padding: '0 20px' }}>
            <BillingPanel />
        </div>
    );
};

export default Billing;
