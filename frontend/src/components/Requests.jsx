import { useState, useEffect } from 'react';
import { db } from '../firebaseConfig.js'; 
import { collection, getDocs } from "firebase/firestore";

const Requests = () => {
    //holds the entire list of request objects.. set to null initially
    const [requestsList, setRequestsList] = useState([]);

    useEffect(() => {
        const getRequests = async () => {
            //reference the 'requests' collection
            const querySnapshot = await getDocs(collection(db, "requests"));
            
            //map through every document... 'doc.id' is the randomized id
            const data = querySnapshot.docs.map(doc => ({
                id: doc.id, 
                ...doc.data()
            }));

            setRequestsList(data);
        };

        getRequests();
    }, []);

    return (
        <div style={{ padding: '20px' }}>
            <h1>DASH All Requests</h1>
            {requestsList.map((req) => (
                <div key={req.id} style={{ borderBottom: '1px solid #eee', padding: '10px' }}>
                    <p><strong>ID:</strong> {req.id}</p>
                    <p><strong>Type:</strong> {req.formType}</p>
                    <p><strong>Requester:</strong> {req.requesterName}</p>
                    <p><strong>Assigned To:</strong> {req.assignedTo}</p>
                    <p><strong>Due:</strong> {req.dueDate?.toDate().toLocaleDateString()}</p>
                    <p><strong>Status:</strong> {req.status}</p>
                </div>
            ))}
        </div>
    );
};

export default Requests;