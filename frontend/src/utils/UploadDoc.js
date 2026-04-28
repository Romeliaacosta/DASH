//Utility for uploading supporting docs to firebase storage
//used by DynamicForm (new request page) and AI chat
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../config/firebaseConfig'; 
 
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];

/**
 * Uploads a file to firebase storage and returns the download URL
 */
export async function uploadSupportingDoc(file, requestType, userId) {
    
    if (!ALLOWED_TYPES.includes(file.type)) {
        throw new Error(`File type not allowed: ${file.name}. Only PDF, PNG, JPEG, and JPG are accepted.`);
    }

    const timestamp = Date.now();
    const safeName  = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path      = `supporting_docs/${userId}/${requestType}/${timestamp}_${safeName}`;
    const storageRef = ref(storage, path);
 
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
 
    return { name: file.name, path, url };
}


/**
 * upload ultiple files and return ref array
 */

export async function uploadSupportingDocs(files, requestType, userId) {
    return Promise.all(files.map(f => uploadSupportingDoc(f, requestType, userId)));
}
