import React from 'react'
import logo from '../assets/logo.png'
import logo_light from '../assets/logo_light.png'

const Logo = ({collapsed, isDark}) => {
    if (collapsed) return null; //this is so we can hide the logo once the sidebar is collapsed

    const currentLogo = isDark ? logo : logo_light;

    return (
        <div style={{ 
            background: 'transparent', 
            borderRadius: 8, 
            margin: '16px 8px', //increased top/bottom margin for breathing room
            padding: '8px', 
            display: 'flex', 
            justifyContent: 'center',
            alignItems: 'center'
        }}>
            <img
                src={currentLogo}
                alt="DASH Logo"
                className="w-full h-auto max-w-[150px]"
            />
        </div>
    )
}

export default Logo
