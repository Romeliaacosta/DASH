import { useState, useEffect } from 'react';
import { db } from '../firebaseConfig.js'; 
import { collection, getDocs, query } from "firebase/firestore";
import { Table, Tag, Input, Button, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import RequestDetailModal from './RequestDetailModal';

const Requests = () => {
    //set to null initially
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [tableParams, setTableParams] = useState({
        pagination: {
            current: 1,
            pageSize: 10,
        },
    });

    //logic for reading from database after clicking a request
    const fetchData = async () => {
        setLoading(true);
        try {
            const collectionNames = ["requests", "travel_authorization_request"]; //
            const fetchPromises = collectionNames.map(colName => getDocs(collection(db, colName)));
            const snapshots = await Promise.all(fetchPromises);

            const allResults = snapshots.flatMap((snapshot, index) =>
                snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    originCollection: collectionNames[index] // Keeps track of the source
                }))
            );
            setData(allResults);
        } catch (error) {
            console.error("Firebase fetch failed: ", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, []);

    //button action logic
    const handleAction = (action, requestId, message) => {
        console.log(`Action: ${action} for request: ${requestId} with message: ${message}`);
        setSelectedRequest(null);
    };
    
    const columns = [
        {
            title: 'ID',
            dataIndex: 'id',
            key: 'id',
            width: '15%',
        },
        {
            title: 'Type',
            dataIndex: 'formType',
            key: 'formType',
            //logic for searching
            filterDropdown : ({setSelectedKeys, selectedKeys, confirm}) => {
                return (
                    <>
                    <Input
                        autoFocus placeholder="Type search text here"
                        value={selectedKeys[0]}
                        onChange={(e)=>{
                            setSelectedKeys(e.target.value?[e.target.value]:[]);
                            confirm({closeDropdown:false})
                        }}
                        onPressEnter={()=>{
                            confirm()
                        }}
                        onBlur={()=>{
                            confirm()
                        }}
                    ></Input>
                    <Button onClick={()=>{confirm()}} type='primary'>Search</Button>
                    </>
                );
            },
            filterIcon: () => {
                return <SearchOutlined/>;
            },
            onFilter: (value, record) => {
                return record.formType ? record.formType.toLowerCase().includes(value.toLowerCase()) : false;
            }
        },
        {
            title: 'Requester',
            dataIndex: 'requesterName',
            key: 'requesterName',
            //logic for searching
            filterDropdown : ({setSelectedKeys, selectedKeys, confirm}) => {
                return (
                    <>
                    <Input
                        autoFocus placeholder="Type search text here"
                        value={selectedKeys[0]}
                        onChange={(e)=>{
                            setSelectedKeys(e.target.value?[e.target.value]:[]);
                            confirm({closeDropdown:false})
                        }}
                        onPressEnter={()=>{
                            confirm()
                        }}
                        onBlur={()=>{
                            confirm()
                        }}
                    ></Input>
                    <Button onClick={()=>{confirm()}} type='primary'>Search</Button>
                    </>
                );
            },
            filterIcon: () => {
                return <SearchOutlined/>;
            },
            onFilter: (value, record) => {
                return record.requesterName ? record.requesterName.toLowerCase().includes(value.toLowerCase()) : false;
            }
        },
        {
            title: 'Assignee',
            dataIndex: 'assignedTo',
            key: 'assignedTo',
            //logic for searching
            filterDropdown : ({setSelectedKeys, selectedKeys, confirm}) => {
                return (
                    <>
                    <Input
                        autoFocus placeholder="Type search text here"
                        value={selectedKeys[0]}
                        onChange={(e)=>{
                            setSelectedKeys(e.target.value?[e.target.value]:[]);
                            confirm({closeDropdown:false})
                        }}
                        onPressEnter={()=>{
                            confirm()
                        }}
                        onBlur={()=>{
                            confirm()
                        }}
                    ></Input>
                    <Button onClick={()=>{confirm()}} type='primary'>Search</Button>
                    </>
                );
            },
            filterIcon: () => {
                return <SearchOutlined/>;
            },
            onFilter: (value, record) => {
                return record.assignedTo ? record.assignedTo.toLowerCase().includes(value.toLowerCase()) : false;
            }
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            //filter values
            filters:[
                {text:'Open', value: 'open'},
                {text:'Closed', value: 'closed'},
            ],
            //filter logic
            onFilter:(value, record)=> record.status.indexOf(value) === 0,
            render: (status) => (
                <Tag color={status === 'open' ? 'green' : 'volcano'}>
                    {(status || 'unknown').toUpperCase()}
                </Tag>
            )
        },
        {
            title: 'Due By',
            dataIndex: 'dueDate',
            key: 'dueDate',
            //color code based on status
            render: (dueDate) => {
                if (!dueDate) return 'No Date';

                // 1. Convert Firebase Timestamp to JS Date
                const date = dueDate.toDate();
                const now = new Date();
                
                // 2. Calculate the difference in days
                const diffInTime = date.getTime() - now.getTime();
                const diffInDays = Math.ceil(diffInTime / (1000 * 3600 * 24));

                // 3. Determine color
                let color = 'green'; // Default (More than 3 days away)
                if (diffInDays < 0) {
                    color = 'volcano'; // Overdue
                } else if (diffInDays <= 3) {
                    color = 'orange'; // Almost due (within 3 days)
                }

                return (
                    <Tag color={color}>
                        {date.toLocaleDateString()}
                    </Tag>
                );
            }
        }
    ]

    //when page loads, useEffect triggers fetchData
    useEffect (() => {
        fetchData();
    }, []);

    //pagination is so user can switch between different number of pages when list of requests is long
    const handleTableChange = (pagination) => {
        setTableParams({ pagination });
    }

    return (
        <div style={{ padding: 16 }}>
            <Typography.Title level={3} style={{ marginBottom: 24 }}>Requests</Typography.Title>
            <Table
                columns={columns}
                dataSource={data}
                rowKey={(record) => record.id}
                loading={loading}
                pagination={tableParams.pagination}
                onChange={(pagination) => setTableParams({ pagination })}
                //logic for clicking the request to send you to request details
                onRow={(record) => ({
                    onClick: () => setSelectedRequest(record),
                    style: { cursor: 'pointer' }
                })}
            />
            <RequestDetailModal
                request={selectedRequest}
                onClose={() => setSelectedRequest(null)}
                onAction={handleAction}
            />
        </div>
    );
};

export default Requests;