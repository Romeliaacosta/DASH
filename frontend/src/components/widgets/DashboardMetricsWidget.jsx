//this is the widget for admin to see total approvals, avg processing time, and request distribution

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Row, Col, Statistic, Divider, Badge, Space, Typography, Spin, Progress, Select, theme } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, PartitionOutlined, CalendarOutlined } from '@ant-design/icons';
import { collection, getDocs, query } from 'firebase/firestore';
import { db } from '../../config/firebaseConfig';
import { useThemeMode, STATUS_COLORS } from '../../contexts/ThemeContext';

const { Text, Title } = Typography;

const DashboardMetricsWidget = () => {
    const { isDark } = useThemeMode();
    const navigate = useNavigate();
    
    //Ant Design's design token
    const { token } = theme.useToken();
    
    const [loading, setLoading] = useState(true);
    const [selectedYear, setSelectedYear] = useState('All');
    const [rawData, setRawData] = useState([]);
    const [metrics, setMetrics] = useState({ approvals: 0, avgProcessingTime: '0 Days', breakdown: [] });
    //counts total requests
    const [totalCount, setTotalCount] = useState(0);
    const [maxTimeFound, setMaxTimeFound] = useState(0);

    //DYNAMIC YEARS: Extracting year from the submitted_at timestamp
    const yearOptions = useMemo(() => {
    const years = new Set();
    rawData.forEach(d => {
        if (d.submitted_at?.toDate) {
        years.add(String(d.submitted_at.toDate().getFullYear()));
        }
    });

    const sortedYears = Array.from(years).sort((a, b) => b - a);
    return [
        { value: 'All', label: 'All Years' },
        ...sortedYears.map(y => ({ value: y, label: y }))
    ];
    }, [rawData]);

    const handleNavigation = (rawType) => {
        const routeMap = {
            purchase_order: '/requests/purchase_order',
            reimbursement_travel: '/requests/reimbursement',
            reimbursement_other: '/requests/reimbursement',
            snoa: '/requests/snoa',
            stipend: '/requests/stipend',
            transfer: '/requests/transfer',
            voucher: '/requests/voucher',
            appointment: '/requests/appointment',
            travel_authorization: '/requests/travel_authorization',
            reconciliation: '/reconciliation',
        };
        navigate(routeMap[rawType] || '/requests');
    };

    const calculateMetrics = React.useCallback((docs, yearFilter) => {
        //TIMESTAMP FILTER: Compare the year of the timestamp to the selected filter
        const filteredDocs = yearFilter === 'All' 
            ? docs 
            : docs.filter(d => {
                if (!d.submitted_at?.toDate) return false;
                return String(d.submitted_at.toDate().getFullYear()) === String(yearFilter);
            });

        const total = filteredDocs.length;
        const approvedCount = filteredDocs.filter(d => d.status === 'approved' || d.status === 'completed').length;

        let totalDays = 0;
        let finishedCount = 0;
        let localMaxTime = 0;
        filteredDocs.forEach(d => {
            const isFinished = ['approved', 'completed', 'rejected'].includes(d.status);
            if (d.submitted_at && d.updated_at && isFinished) {
                const diffDays = (d.updated_at.toDate() - d.submitted_at.toDate()) / (1000 * 60 * 60 * 24);
                const days = Math.max(0, diffDays);
                totalDays += Math.max(0, diffDays);
                finishedCount++;
                if (days > localMaxTime) localMaxTime = days;
            }
        });
        const avg = finishedCount > 0 ? (totalDays / finishedCount) : 0;

        const typeMap = {};
        filteredDocs.forEach(d => {
            if (d.status !== 'completed' && d.status !== 'rejected') {
            const rawType = d.request_type || 'Misc';
            let typeLabel = rawType === 'snoa' ? 'SNOA' : rawType.charAt(0).toUpperCase() + rawType.slice(1).replace(/_/g, ' ');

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
            avgProcessingTime: avg.toFixed(1),
            breakdown
        });

        setTotalCount(total);
        setMaxTimeFound(localMaxTime);

    }, [isDark, token]);

    useEffect(() => {
        const fetchAllDocs = async () => {
            setLoading(true);
            try {
            const q = query(collection(db, "requests"));
            const querySnapshot = await getDocs(q);
            const docs = querySnapshot.docs.map(doc => doc.data());
            setRawData(docs);
            calculateMetrics(docs, selectedYear);
            } catch (error) {
            console.error("Fetch Error:", error);
            } finally {
            setLoading(false);
            }
        };
    fetchAllDocs();
    }, [calculateMetrics, selectedYear]); 

    //triggered on Year Filter or Theme Toggle
    useEffect(() => {
    if (rawData.length > 0) {
        calculateMetrics(rawData, selectedYear);
    }
    }, [selectedYear, calculateMetrics, rawData]);

    const handleYearChange = (value) => {
        setSelectedYear(value);
    };

    //approval rate: What % of our total requests are actually approved?
    const approvalPercent = totalCount > 0 
        ? (metrics.approvals / totalCount) * 100 
        : 0;

    //time efficiency: How does our average compare to our slowest request?
    //(If avg is 2 days and max is 10 days, bar is at 80%)
    const avgTimeNum = parseFloat(metrics.avgProcessingTime);
    const timePercent = maxTimeFound > 0 
        ? Math.max(0, 100 - (avgTimeNum / maxTimeFound) * 100) 
        : 0;

    return (
    <Card 
        title={<Title level={4} style={{ margin: 0 }}><PartitionOutlined /> Dashboard Analytics</Title>} 
        extra={
        <Select 
            value={selectedYear} 
            prefix={<CalendarOutlined />}
            style={{ width: 140 }} 
            onChange={handleYearChange}
            options={yearOptions}
        />
        }
        style={{ borderRadius: token.borderRadiusLG }}
    >
        <Spin spinning={loading}>
        <Row gutter={[32, 32]}>
            <Col xs={24} sm={12}>
            <Text style={{ fontSize: 16, display: 'block', marginBottom: 8 }} type="secondary">
                Total Approvals
            </Text>
            <Title level={2} style={{ margin: 0, color: token.colorSuccess }}>
                <CheckCircleOutlined style={{ marginRight: 8 }} />
                {metrics.approvals}
            </Title>
            <Progress percent={approvalPercent} showInfo={false} strokeColor={token.colorSuccess} strokeWidth={6} style={{ marginTop: 12 }} />
            </Col>
            
            <Col xs={24} sm={12}>
            <Text style={{ fontSize: 16, display: 'block', marginBottom: 8 }} type="secondary">
                Average Processing Time
            </Text>
            <Title level={2} style={{ margin: 0, color: token.colorPrimary }}>
                <ClockCircleOutlined style={{ marginRight: 8 }} />
                {`${metrics.avgProcessingTime} Days`}
            </Title>
            <Progress percent={timePercent} showInfo={false} strokeColor={token.colorPrimary} strokeWidth={6} style={{ marginTop: 12 }} />
            </Col>

            <Col span={24}>
            <Divider orientation="left">
                <Text strong style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6 }}>
                Active Requests Distribution
                </Text>
            </Divider>
            <Row gutter={[16, 16]}>
                {metrics.breakdown?.map((item, index) => (
                <Col xs={24} lg={12} key={index}>
                    <div 
                    onClick={() => handleNavigation(item.raw)}
                    style={{ 
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '16px 24px', background: token.colorFillAlter,
                        borderRadius: token.borderRadiusLG, border: `1px solid ${token.colorBorderSecondary}`,
                        cursor: 'pointer', transition: 'all 0.2s'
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
                        <Text style={{ fontSize: 16 }} strong>{item.type}</Text>
                        <Space size={8} wrap>
                        {item.statusSummary?.map((s, i) => (
                            <Badge key={i} color={s.color} text={<span style={{ fontSize: 12 }}>{s.label}</span>} />
                        ))}
                        </Space>
                    </Space>
                    <Badge 
                        count={item.count} 
                        style={{ backgroundColor: item.primaryColor, fontSize: 14, height: 24, minWidth: 24, lineHeight: '24px' }} 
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