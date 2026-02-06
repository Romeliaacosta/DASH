import React from 'react'
import logo from '../assets/logo.png'

const Logo = ({collapsed}) => {
    if (collapsed) return null; //this is so we can hide the logo once the sidebar is collapsed
    return (
        <div className="logo py-4 px-2">
            <img 
                src={logo} 
                alt="DASH Logo" 
                className="w-full h-auto max-w-[150px]" 
            />
        </div>
    )
}

export default Logo