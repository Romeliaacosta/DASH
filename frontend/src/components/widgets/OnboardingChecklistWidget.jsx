// OnboardingChecklistWidget — shown only to new_hire users on their dashboard.
//
// Onboarding steps: offer letter review, signature, and document submission.
// Checked state is saved to Firestore so admin can see the new hire's progress —
// not just the student. For demo users (no real uid) we fall back to local state only.
import { useEffect, useState } from "react";
import { Card, Checkbox, Progress, Space, Spin, Typography } from "antd";
import { OrderedListOutlined } from "@ant-design/icons";
import { doc, getDoc, updateDoc } from "firebase/firestore";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";

const { Text } = Typography;

// Exactly the three steps the client described in the onboarding workflow
const CHECKLIST_ITEMS = [
  { key: "reviewOffer",  label: "Review your offer letter" },
  { key: "signOffer",    label: "Sign your offer letter" },
  { key: "submitDocs",   label: "Submit required onboarding documents" },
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

          <Space direction="vertical" style={{ width: "100%" }}>
            {CHECKLIST_ITEMS.map((item) => (
              <Checkbox
                key={item.key}
                checked={!!checked[item.key]}
                onChange={() => toggle(item.key)}
              >
                <Text delete={!!checked[item.key]}>{item.label}</Text>
              </Checkbox>
            ))}
          </Space>
        </>
      )}
    </Card>
  );
}
