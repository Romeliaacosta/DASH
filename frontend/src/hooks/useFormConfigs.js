import { useState, useEffect } from 'react';


let cache = null; 
let fetchPromise = null; //cache the promise so we don't fetch multiple times

export function useFormConfigs() {
    const [formConfigs, setFormConfigs] = useState(cache ?? {});
    const [loading, setLoading] = useState(cache === null);
    const [error, setError] = useState(null);



    useEffect(() => {
        if (cache !== null) return; //already loaded

        //if no fetch in, start one and cache the promise so other callers share ir
        if (!fetchPromise) {
            fetchPromise = fetch('/api/form-configs')
                .then(res => {
                    if (!res.ok) throw new Error('Failed to load form configs');
                    return res.json();
                })
                .then(data => {
                    cache = data;
                    return data;
                })
                .catch(err => {
                    fetchPromise = null; //reset the promise so we can try again
                    throw err;
                });
        }

        //all callers share the same promise
        fetchPromise.then(data => {
            setFormConfigs(data);
        })
        .catch(err => setError(err.message))
        .finally(() => setLoading(false));
    }, []);

    return { formConfigs, loading, error };
}
