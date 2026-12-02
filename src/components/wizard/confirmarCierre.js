// ============================================================================
//  confirmarCierre — dialogo de "terminar sesion".
//
//  Vive en su propio archivo para que FinishSession.jsx solo exporte
//  componentes (lo exige react-refresh para la recarga en caliente).
// ============================================================================
import Swal from "sweetalert2";

/**
 * Pide confirmación y termina la sesión.
 * @returns {Promise<boolean>} true si el usuario confirmó.
 */
export async function confirmarCierre({ users, endSession, navigate, to = "/asistente/servidor" }) {
  const res = await Swal.fire({
    title: "¿Terminar esta configuración?",
    html:
      `<p>Se borrarán los datos del servidor y los <strong>${users.length} usuario${
        users.length === 1 ? "" : "s"
      }</strong> con sus contraseñas.</p>` +
      "<p style='margin-top:8px;font-size:.9em;color:#b45309'><strong>Asegúrate de haber descargado</strong> los scripts y los perfiles .ovpn: no se pueden recuperar después.</p>",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, empezar de cero",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#E11D48",
    background: "#F9FAFB",
    customClass: { popup: "rounded-2xl shadow-xl" },
  });

  if (!res.isConfirmed) return false;

  endSession();
  navigate(to);
  Swal.fire({
    icon: "success",
    title: "Sesión terminada",
    text: "Puedes configurar otra VPN desde cero.",
    toast: true,
    position: "top-end",
    showConfirmButton: false,
    timer: 2200,
    timerProgressBar: true,
    background: "#F9FAFB",
  });
  return true;
}

