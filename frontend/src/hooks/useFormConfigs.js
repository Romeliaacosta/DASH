import { useState, useEffect } from 'react';


let cache = null; 

export function useFormConfigs() {
    const [formConfigs, setFormConfigs] = useState(cache ?? {});
    const [loading, setLoading] = useState(cache === null);
    const [error, setError] = useState(null);



    useEffect(() => {
        if (cache !== null) return; //already loaded

        fetch('/api/form-configs')
            .then(res => {
                if (!res.ok) throw new Error('Failed to load form configs');
                return res.json();
            })
            .then(data => {
                cache = data;
                setFormConfigs(data);
            })
            .catch(err => setError(err.message))
            .finally(() => setLoading(false));
    }, []);

    return { formConfigs, loading, error };
}