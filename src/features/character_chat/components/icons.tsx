import type { SvgIconProps } from '@mui/material/SvgIcon';
import SvgIcon from '@mui/material/SvgIcon';

const icon = (path: string, props: SvgIconProps) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    <path d={path} />
  </SvgIcon>
);

export const SendIcon = (props: SvgIconProps) =>
  icon('M2.01 21L23 12 2.01 3 2 10l15 2-15 2z', props);

export const StopIcon = (props: SvgIconProps) => icon('M6 6h12v12H6z', props);

export const MenuIcon = (props: SvgIconProps) =>
  icon('M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z', props);

export const SettingsIcon = (props: SvgIconProps) =>
  icon(
    'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84a.484.484 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87a.49.49 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z',
    props,
  );

export const PeopleIcon = (props: SvgIconProps) =>
  icon(
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
    props,
  );

export const PersonIcon = (props: SvgIconProps) =>
  icon(
    'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    props,
  );

export const GroupIcon = (props: SvgIconProps) =>
  icon(
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
    props,
  );

export const AddIcon = (props: SvgIconProps) =>
  icon('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z', props);

export const DeleteIcon = (props: SvgIconProps) =>
  icon(
    'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    props,
  );

export const ChatIcon = (props: SvgIconProps) =>
  icon(
    'M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z',
    props,
  );

export const ArrowBackIcon = (props: SvgIconProps) =>
  icon('M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z', props);

export const CloseIcon = (props: SvgIconProps) =>
  icon(
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    props,
  );

export const UploadIcon = (props: SvgIconProps) =>
  icon('M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z', props);

export const DarkModeIcon = (props: SvgIconProps) =>
  icon(
    'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z',
    props,
  );

export const LightModeIcon = (props: SvgIconProps) =>
  icon(
    'M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM1 13h3v-2H1v2zm10-9h2V1h-2v3zm7.24 1.63l1.41-1.41-1.79-1.79-1.41 1.41 1.79 1.79zM17 13v-2h3v2h-3zm-5 9h2v-3h-2v3zm7.24-2.76l1.41-1.41-1.79-1.79-1.41 1.41 1.79 1.79zM4.96 19.76l1.79-1.79-1.41-1.41-1.79 1.79 1.41 1.41zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
    props,
  );
