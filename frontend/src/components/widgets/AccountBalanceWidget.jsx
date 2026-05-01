// AccountBalanceWidget — placeholder for faculty fund account balances.
// Faculty manually update their own balances to track pending spending in real time.
// Full fund account management (CRUD + dropdown on request forms) is a future sprint.
import { Card, Empty, Typography } from "antd";
import { WalletOutlined } from "@ant-design/icons";

const { Text } = Typography;

export default function AccountBalanceWidget() {
  return (
    <Card title={<span><WalletOutlined /> Fund Accounts</span>}>
      {/* TODO: replace with faculty's fund accounts — account number, name, balance,
          and a way to manually adjust it after submitting a request */}
      <Empty
        description={
          <div style={{ textAlign: 'center' }}>
            <Text strong style={{ display: 'block' }}>Coming Soon!</Text>
            <Text type="secondary">
              We are working on a way for you to track your fund balances directly here.
            </Text>
          </div>
        }
      />
    </Card>
  );
}
