import { Spinner } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";

export function Splash() {
  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
      }}
    >
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: 20,
          background: "var(--ultramarine)",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="chat" size={44} strokeWidth={1.8} />
      </div>
      <Spinner />
    </div>
  );
}
