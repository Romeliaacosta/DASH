// AccountBalanceWidget — placeholder for faculty fund account info.
//
// Faculty manage their own fund accounts and select from them when submitting requests.
// The actual fund account feature is Sprint 3 task 1.5, so this just reserves the
// dashboard real estate and gives faculty a heads-up that it's coming.
import { Card, Empty, Typography } from "antd";
import { WalletOutlined } from "@ant-design/icons";

const { Text } = Typography;

export default function AccountBalanceWidget() {
  return (
    <Card title={<span><WalletOutlined /> Fund Accounts</span>}>
      {/* TODO (task 1.5): replace this with a list of the faculty member's accounts,
          each showing account number, name, and current balance pulled from Firestore */}
      <Empty
        description={
          <Text type="secondary">
            Fund account management coming soon.
          </Text>
        }
      />
    </Card>
  );
}
