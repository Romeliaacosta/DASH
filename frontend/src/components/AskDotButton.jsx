import { Button } from 'antd';
import DotRobotIcon from './DotRobotIcon';

const AskDotButton = ({ isDark, onClick }) => {
  const baseStyle = isDark
    ? {
        background: 'linear-gradient(135deg, #102033 0%, #16314a 100%)',
        border: '1px solid #244a6b',
        boxShadow: '0 0 0 1px rgba(56,189,248,0.08), 0 8px 24px rgba(8,145,178,0.18)',
        color: '#E6F7FF',
      }
    : {
        background: 'linear-gradient(135deg, #EBF5FF 0%, #DCEEFB 100%)',
        border: '1px solid #93C5FD',
        boxShadow: '0 0 0 1px rgba(56,189,248,0.12), 0 4px 16px rgba(8,145,178,0.12)',
        color: '#0C3A5E',
      };

  const dotStyle = isDark
    ? {
        background: '#22D3EE',
        boxShadow: '0 0 8px rgba(34,211,238,0.9), 0 0 18px rgba(34,211,238,0.45)',
      }
    : {
        background: '#0891B2',
        boxShadow: '0 0 6px rgba(8,145,178,0.7), 0 0 14px rgba(8,145,178,0.3)',
      };

  return (
    <Button
      type="text"
      onClick={onClick}
      style={{
        height: 36,
        padding: '0 12px',
        borderRadius: 999,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontWeight: 700,
        fontSize: 13,
        ...baseStyle,
      }}
    >
      <DotRobotIcon isDark={isDark} />
      <span style={{ display: 'flex', alignItems: 'center' }}>
        <span>Ask D</span>
        <span style={{ width: 8, height: 8, margin: '0 2px', borderRadius: '50%', ...dotStyle }} />
        <span>T</span>
      </span>
    </Button>
  );
};

export default AskDotButton;
