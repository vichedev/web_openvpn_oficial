// ============================================================================
//  WizardLayout — el armazon del asistente.
//
//  Cuatro pasos en orden: Servidor -> Usuarios -> Scripts -> Perfiles.
//  El diseño (navegacion a la izquierda, contenido a la derecha) vive en
//  ui/StepLayout, que comparte con "Anadir clientes".
//
//  Cada paso es una URL propia (/asistente/servidor, /asistente/usuarios...),
//  así el boton "atras" del navegador y los enlaces directos funcionan.
// ============================================================================
import React from "react";
import { useVpnConfig } from "../../hooks/useVpnConfig";
import StepLayout, { SummaryCard } from "../ui/StepLayout";
import { STEPS, useStepState } from "./steps";
import { FinishSessionLink } from "./FinishSession";

/** Resumen permanente de la configuración, visible en todos los pasos. */
const WizardSummary = () => {
  const { session, users, names, isV6, net } = useVpnConfig();
  const proto = isV6 ? "TCP" : session.protocol.toUpperCase();

  return (
    <SummaryCard
      rows={[
        { label: "Servidor", value: session.publicIp || "—", warn: !session.publicIp },
        { label: "Puerto", value: `${session.port}/${proto}` },
        { label: "Red VPN", value: net.valid ? net.network : session.vpnNetwork },
        { label: "Usuarios", value: users.length, warn: users.length === 0 },
        { label: "CA", value: `${names.ca}.crt` },
      ]}
    />
  );
};

const WizardLayout = ({ current, title, description, children, next, prev, nextDisabled }) => {
  const state = useStepState();

  return (
    <StepLayout
      eyebrow="Asistente de VPN"
      navLabel="Pasos del asistente"
      title={title}
      description={description}
      steps={STEPS}
      state={state}
      current={current}
      basePath="/asistente"
      summary={<WizardSummary />}
      footer={<FinishSessionLink />}
      next={next}
      prev={prev}
      nextDisabled={nextDisabled}
    >
      {children}
    </StepLayout>
  );
};

export default WizardLayout;
