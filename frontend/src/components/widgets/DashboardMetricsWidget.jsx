//this is the widget for admin to see total approvals, avg processing time, and request distribution

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Row, Col, Statistic, Divider, Badge, Space, Typography, Spin, Progress, theme } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, PartitionOutlined } from '@ant-design/icons';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '../../config/firebaseConfig';
import { useThemeMode, STATUS_COLORS } from '../../contexts/ThemeContext';

const { Text } = Typography;

const DashboardMetricsWidget = () => {
    const { isDark } = useThemeMode();
    const navigate = useNavigate();
    
    //Ant Design's design token
    const { token } = theme.useToken();
    
    const [loading, setLoading] = useState(true);
    const [metrics, setMetrics] = useState({ approvals: 0, avgProcessingTime: '0 Days', breakdown: [] });

    //route mapping
    const handleNavigation = (rawType) => {
        const routeMap = {
            purchase_order:        '/requests/purchase_order',
            reimbursement_travel:  '/requests/reimbursement',
            reimbursement_other:   '/requests/reimbursement',
            snoa:                  '/requests/snoa',
            stipend:               '/requests/stipend',
            transfer:              '/requests/transfer',
            voucher:               '/requests/voucher',
            appointment:           '/requests/appointment',
            travel_authorization:  '/requests/travel_authorization',
            reconciliation:        '/reconciliation',
        };
        navigate(routeMap[rawType] || '/requests');
    };

    useEffect(() => {
        const fetchMetrics = async () => {
            setLoading(true);
            try {
                const q = query(collection(db, "requests"));
                const querySnapshot = await getDocs(q);
                const docs = querySnapshot.docs.map(doc => doc.data());

                const approvedCount = docs.filter(d => d.status === 'approved' || d.status === 'completed').length;
                let totalDays = 0;
                let finishedCount = 0;

                docs.forEach(d => {
                    const isFinished = ['approved', 'completed', 'rejected'].includes(d.status);
                    if (d.submitted_at && d.updated_at && isFinished) {
                        const diffDays = (d.updated_at.toDate() - d.submitted_at.toDate()) / (1000 * 60 * 60 * 24);
                        totalDays += Math.max(0, diffDays);
                        finishedCount++;
                    }
                });

                const typeMap = {};
                docs.forEach(d => {
                    if (d.status !== 'completed' && d.status !== 'rejected') {
                        const rawType = d.request_type || 'Misc';
                        const typeLabel = rawType.charAt(0).toUpperCase() + rawType.slice(1).replace(/_/g, ' ');

                        if (!typeMap[typeLabel]) {
                            typeMap[typeLabel] = { count: 0, statuses: {}, raw: rawType };
                        }
                        typeMap[typeLabel].count++;
                        const s = d.status || 'unknown';
                        typeMap[typeLabel].statuses[s] = (typeMap[typeLabel].statuses[s] || 0) + 1;
                    }
                });

                const themeKey = isDark ? 'dark' : 'light';
                const breakdown = Object.entries(typeMap).map(([type, val]) => {
                    const statusSummary = Object.entries(val.statuses).map(([status, count]) => ({
                        label: `${count} ${status.replace(/_/g, ' ')}`,
                        color: STATUS_COLORS[themeKey][status] || token.colorPrimary
                    }));

                    return {
                        type,
                        raw: val.raw,
                        count: val.count,
                        statusSummary,
                        primaryColor: STATUS_COLORS[themeKey][Object.keys(val.statuses)[0]] || token.colorPrimary
                    };
                });

                setMetrics({
                    approvals: approvedCount,
                    avgProcessingTime: `${finishedCount > 0 ? (totalDays / finishedCount).toFixed(1) : 0} Days`,
                    breakdown
                });
            } catch (error) { 
                console.error(error); 
            } finally { 
                setLoading(false); 
            }
        };
        fetchMetrics();
    }, [isDark, token.colorPrimary]);

    return (
        <Card 
            title={<Space><PartitionOutlined /> Dashboard Analytics</Space>} 
            style={{ borderRadius: token.borderRadiusLG }}
        >
            <Spin spinning={loading}>
                <Row gutter={[token.marginLG, token.marginLG]}>
                    <Col xs={24} sm={12}>
                        <Statistic 
                            title={<Text type="secondary">Total Approvals</Text>}
                            value={metrics.approvals} 
                            valueStyle={{ color: token.colorSuccess, fontWeight: 'bold' }}
                            prefix={<CheckCircleOutlined />} 
                        />
                        <Progress percent={75} showInfo={false} strokeColor={token.colorSuccess} size="small" />
                    </Col>
                    <Col xs={24} sm={12}>
                        <Statistic 
                            title={<Text type="secondary">Average Processing Time</Text>}
                            value={metrics.avgProcessingTime} 
                            valueStyle={{ color: token.colorPrimary, fontWeight: 'bold' }}
                            prefix={<ClockCircleOutlined />} 
                        />
                        <Progress percent={45} showInfo={false} strokeColor={token.colorPrimary} size="small" />
                    </Col>

                    <Col span={24}>
                        <Divider orientation="left">
                            <Text type="secondary" style={{ fontSize: token.fontSizeSM, textTransform: 'uppercase' }}>
                                Active Requests Distribution
                            </Text>
                        </Divider>
                        <Row gutter={[token.marginSM, token.marginSM]}>
                            {metrics.breakdown?.map((item, index) => (
                                <Col xs={24} lg={12} key={index}>
                                    <div 
                                        onClick={() => handleNavigation(item.raw)}
                                        style={{ 
                                            display: 'flex', 
                                            justifyContent: 'space-between', 
                                            alignItems: 'center',
                                            padding: `${token.paddingSM}px ${token.padding}px`,
                                            background: token.colorFillAlter,
                                            borderRadius: token.borderRadius,
                                            border: `1px solid ${token.colorBorderSecondary}`,
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.borderColor = token.colorPrimary;
                                            e.currentTarget.style.backgroundColor = token.colorFillSecondary;
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.borderColor = token.colorBorderSecondary;
                                            e.currentTarget.style.backgroundColor = token.colorFillAlter;
                                        }}
                                    >
                                        <Space direction="vertical" size={0}>
                                            <Text strong>{item.type}</Text>
                                            <Space size={token.marginXXS} wrap>
                                                {item.statusSummary?.map((s, i) => (
                                                    <Badge 
                                                        key={i} 
                                                        status="processing" 
                                                        color={s.color} 
                                                        text={<span style={{ fontSize: '10px', color: token.colorTextSecondary }}>{s.label}</span>} 
                                                    />
                                                ))}
                                            </Space>
                                        </Space>
                                        <Badge 
                                            count={item.count} 
                                            style={{ backgroundColor: item.primaryColor }} 
                                        />
                                    </div>
                                </Col>
                            ))}
                        </Row>
                    </Col>
                </Row>
            </Spin>
        </Card>
    );
};

export default DashboardMetricsWidget;