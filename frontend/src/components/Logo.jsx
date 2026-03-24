import React from 'react'
import logo from '../assets/logo.png'

const Logo = ({collapsed}) => {
    if (collapsed) return null; //this is so we can hide the logo once the sidebar is collapsed
    return (
        <div style={{ background: '#0b1120', borderRadius: 8, margin: 8, padding: '16px 8px', display: 'flex', justifyContent: 'center' }}>
            <img
                src={logo}
                alt="DASH Logo"
                className="w-full h-auto max-w-[150px]"
            />
        </div>
    )
}

export default Logo