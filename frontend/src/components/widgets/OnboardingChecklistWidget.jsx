// OnboardingChecklistWidget — shown only to new_hire users on their dashboard.
//
// Two onboarding steps: sign the offer letter, and submit all required HR documents.
// Checked state is saved to Firestore so admin can see the new hire's progress —
// not just the student. For demo users (no real uid) we fall back to local state only.
import { useEffect, useState } from "react";
import { Card, Checkbox, Progress, Space, Spin, Typography } from "antd";
import { OrderedListOutlined } from "@ant-design/icons";
import { doc, getDoc, updateDoc } from "firebase/firestore";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";

const { Text } = Typography;

// Two steps confirmed by the client: sign the offer letter, then submit all
// required HR documents (I-9, background check, direct deposit, new employee training, etc.)
const CHECKLIST_ITEMS = [
  {
    key:   "signOffer",
    label: "Sign offer letter",
    desc:  "Review and sign your employment offer",
  },
  {
    key:   "submitDocs",
    label: "Submit required onboarding documents",
    desc:  "I-9, background check, direct deposit, and new employee training",
  },
];

export default function OnboardingChecklistWidget() {
  const { user } = useAuth();
  const [checked, setChecked] = useState({});
  const [loading, setLoading] = useState(true);

  // Load saved progress from Firestore when the component mounts
  useEffect(() => {
    const loadProgress = async () => {
      // Demo users don't have a real uid, so there's nothing to load from Firestore
      if (!user?.uid) {
        setLoading(false);
        return;
      }

      try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          const saved = userDoc.data()?.onboardingStatus || {};
          setChecked(saved);
        }
      } catch (err) {
        console.error("OnboardingChecklist load error:", err);
      } finally {
        setLoading(false);
      }
    };

    loadProgress();
  }, [user?.uid]);

  const toggle = async (key) => {
    const updated = { ...checked, [key]: !checked[key] };
    setChecked(updated); // optimistic update so the UI feels instant

    // Persist right away — admin needs to see the current status in real time
    if (user?.uid) {
      try {
        await updateDoc(doc(db, "users", user.uid), {
          onboardingStatus: updated,
        });
      } catch (err) {
        console.error("OnboardingChecklist save error:", err);
      }
    }
  };

  const doneCount = CHECKLIST_ITEMS.filter((item) => !!checked[item.key]).length;
  const pct = Math.round((doneCount / CHECKLIST_ITEMS.length) * 100);

  return (
    <Card
      title={
        <Space>
          <OrderedListOutlined />
          Onboarding Checklist
        </Space>
      }
    >
      {loading ? (
        <Spin />
      ) : (
        <>
          <Progress percent={pct} style={{ marginBottom: 16 }} />

          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            {CHECKLIST_ITEMS.map((item) => (
              <Checkbox
                key={item.key}
                checked={!!checked[item.key]}
                onChange={() => toggle(item.key)}
              >
                <div>
                  <Text strong delete={!!checked[item.key]} style={{ fontSize: 16 }}>{item.label}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 13 }}>{item.desc}</Text>
                </div>
              </Checkbox>
            ))}
          </Space>
        </>
      )}
    </Card>
  );
}
