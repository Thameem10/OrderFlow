import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Layers,
  Tag,
  MapPin,
  UserCircle,
  CreditCard,
  Calculator,
  RotateCcw,
  BarChart3,
  Settings,
  Shield,
  FileText,
  ChevronRight,
  Menu,
  Percent,
  Building2,
  ClipboardList,
  PackageCheck,
  UserCog,
  Truck,
  Clock
} from 'lucide-react';

interface SubMenuItem {
  label: string;
  path: string;
  icon: React.ElementType;
  description?: string;
  permission?: string;
}

interface MenuItem {
  label: string;
  icon: React.ElementType;
  path?: string;
  permission?: string;
  subItems?: SubMenuItem[];
}

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

const menuItems: MenuItem[] = [
  {
    label: 'Dashboard',
    icon: LayoutDashboard,
    path: '/',
    permission: 'dashboard_view'
  },
  {
    label: 'Orders',
    icon: ShoppingCart,
    path: '/orders',
    permission: 'orders_view'
  },
  {
    label: 'Purchase',
    icon: ClipboardList,
    subItems: [
      { label: 'Vendors', path: '/inventory/vendors', icon: Building2, description: 'Manage suppliers and vendors', permission: 'vendors_view' },
      { label: 'Purchase Orders', path: '/inventory/purchase-orders', icon: ClipboardList, description: 'Create and manage purchase orders', permission: 'purchase_orders_view' },
    ]
  },
  {
    label: 'Stock',
    icon: PackageCheck,
    subItems: [
      { label: 'Stock Adjustment', path: '/inventory/stock-adjustment', icon: PackageCheck, description: 'Directly adjust inventory levels', permission: 'products_view' }
    ]
  },
  {
    label: 'Inventory',
    icon: Package,
    subItems: [
      { label: 'Categories', path: '/inventory/categories', icon: Layers, description: 'Organize categories', permission: 'categories_view' },
      { label: 'Brands', path: '/inventory/brands', icon: Tag, description: 'Manage brands', permission: 'brands_view' },
      { label: 'Products', path: '/inventory/products', icon: Package, description: 'Manage product catalog', permission: 'products_view' },
      { label: 'Promotions', path: '/inventory/promotions', icon: Percent, description: 'Manage promotional offers', permission: 'promotions_view' },
    ]
  },
  {
    label: 'Locations',
    icon: MapPin,
    path: '/locations',
    permission: 'locations_view'
  },
  {
    label: 'Customers',
    icon: UserCircle,
    path: '/customers',
    permission: 'customers_view'
  },
  {
    label: 'Payments',
    icon: CreditCard,
    subItems: [
      { label: 'Payment Records', path: '/payments', icon: CreditCard, description: 'View all payments', permission: 'payments_view' },
      { label: 'Settlements', path: '/payments/settlement', icon: Calculator, description: 'T+2 settlement tracker', permission: 'settlements_view' }
    ]
  },
  {
    label: 'Refunds',
    icon: RotateCcw,
    path: '/refunds',
    permission: 'refunds_view'
  },
  {
    label: 'Reports',
    icon: BarChart3,
    subItems: [
      { label: 'Locations Wise', path: '/reports/locations', icon: MapPin, description: 'Location-based performance reports', permission: 'dashboard_view' },
      { label: 'Stock Report', path: '/reports/stock', icon: Package, description: 'Inventory and stock levels', permission: 'products_view' },
      { label: 'Collections by Paymode', path: '/reports/collections', icon: CreditCard, description: 'Payment method collections', permission: 'payments_view' },
      { label: 'Sales by Product', path: '/reports/sales', icon: BarChart3, description: 'Product-wise sales analysis', permission: 'orders_view' },
      { label: 'Dispute Payments', path: '/reports/disputes', icon: FileText, description: 'Payment dispute tracking', permission: 'payments_view' }
    ]
  },
  {
    label: 'Settings',
    icon: Settings,
    subItems: [
      { label: 'General Setting', path: '/settings/general', icon: Settings, description: 'Configure global settings', permission: 'settings_view' },
      { label: 'Company Settings', path: '/settings/company', icon: Building2, description: 'Manage company information', permission: 'settings_view' },
      { label: 'Delivery Charges', path: '/settings/delivery-charges', icon: Truck, description: 'Manage pincode delivery charges', permission: 'settings_view' },
      { label: 'Pickup Slots', path: '/settings/pickup-slots', icon: Clock, description: 'Manage order pickup time slots', permission: 'settings_view' },
      { label: 'Users', path: '/settings/users', icon: UserCog, description: 'Manage user accounts', permission: 'users_view' },
      { label: 'Permissions', path: '/settings/permissions', icon: Shield, description: 'Configure role permissions', permission: 'permissions_view' },
      { label: 'Audit Logs', path: '/settings/audit', icon: FileText, description: 'View system audit logs', permission: 'audit_logs_view' }
    ]
  }
];

export function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const location = useLocation();
  const { hasPermission } = useAuth();
  const { inventorySimpleMode, advancedStockManagement, companyLogo } = useSettings();
  const IMAGE_BASE_URL = import.meta.env.VITE_IAMGE_BASE_URL ?? '';

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [submenuPosition, setSubmenuPosition] = useState({ top: 0, left: 0 });
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const menuRefs = useRef<{ [key: string]: HTMLButtonElement | HTMLAnchorElement | null }>({});

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.submenu-card') && !target.closest('.menu-item-button') && !target.closest('.tooltip-card')) {
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMenuClick = (label: string) => {
    if (isCollapsed) {
      onToggle();
    }

    if (openMenu === label) {
      setOpenMenu(null);
    } else {
      const ref = menuRefs.current[label];
      if (ref) {
        const rect = ref.getBoundingClientRect();
        setSubmenuPosition({
          top: rect.top,
          left: rect.right + 8
        });
      }
      setOpenMenu(label);
    }
  };

  const handleMouseEnter = (label: string, element: HTMLElement) => {
    if (isCollapsed) {
      const rect = element.getBoundingClientRect();
      setTooltipPosition({
        top: rect.top,
        left: rect.right + 8
      });
      setHoveredMenu(label);
    }
  };

  const handleMouseLeave = () => {
    if (isCollapsed) {
      setHoveredMenu(null);
    }
  };

  const filteredMenuItems = menuItems.map(item => {
    // If the item has a permission and user lacks it, and no subItems, hide it.
    if (item.permission && !hasPermission(item.permission) && !item.subItems) {
      return null;
    }

    // Hide Locations if Advanced Stock Management is disabled
    if (item.label === 'Locations' && !advancedStockManagement) {
      return null;
    }

    // If it has subItems, filter them based on permissions
    let visibleSubItems: SubMenuItem[] | undefined;
    if (item.subItems) {
      visibleSubItems = item.subItems.filter(sub => {
        // Skip Purchase Orders if simple mode is enabled
        if (inventorySimpleMode && sub.label === 'Purchase Orders') {
          return false;
        }
        return !sub.permission || hasPermission(sub.permission);
      });
      // If none of the subItems are visible, hide this parent entirely
      if (visibleSubItems.length === 0) {
        return null; // Both for defined permissions lacking access, and undefined (like Inventory)
      }
    }

    // Return the item with only the visible subItems
    return {
      ...item,
      subItems: visibleSubItems
    };
  }).filter(Boolean) as MenuItem[];

  const isMenuActive = (item: MenuItem) => {
    if (item.path) {
      return location.pathname === item.path;
    }
    if (item.subItems) {
      return item.subItems.some(sub => location.pathname === sub.path);
    }
    return false;
  };

  return (
    <>
      <div className={`fixed left-0 top-0 h-screen bg-[#1A2035] flex flex-col transition-all duration-300 ${isCollapsed ? 'w-[70px]' : 'w-[220px]'}`}>
        <div className="px-4 py-5 border-b border-gray-700/50">
          {!isCollapsed ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {companyLogo ? (
                  <img
                    src={`${IMAGE_BASE_URL}${companyLogo}`}
                    alt="Logo"
                    className="h-8 w-8 object-contain"
                  />
                ) : (
                  <PackageCheck className="h-6 w-6 text-[#4F6AF0]" />
                )}
                {!isCollapsed && (
                  <div>
                    <h1 className="text-white font-semibold text-base">OrderFlow</h1>
                    <p className="text-gray-400 text-xs">Admin Panel</p>
                  </div>
                )}
              </div>
              <button
                onClick={onToggle}
                className="p-2 text-white/70 hover:text-white hover:bg-[#1E2742] rounded-lg transition-colors"
                title="Collapse sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-3">
              {companyLogo ? (
                <img
                  src={`${IMAGE_BASE_URL}${companyLogo}`}
                  alt="Logo"
                  className="h-8 w-8 object-contain"
                />
              ) : (
                <PackageCheck className="h-6 w-6 text-[#4F6AF0]" />
              )}
              <button
                onClick={onToggle}
                className="p-2 text-white/70 hover:text-white hover:bg-[#1E2742] rounded-lg transition-colors"
                title="Expand sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 py-4 overflow-y-auto">
          <div className="space-y-1 px-2">
            {filteredMenuItems.map((item) => {
              const Icon = item.icon;
              const isActive = isMenuActive(item);
              const hasSubMenu = item.subItems && item.subItems.length > 0;

              if (hasSubMenu) {
                return (
                  <button
                    key={item.label}
                    ref={(el) => (menuRefs.current[item.label] = el)}
                    onClick={() => handleMenuClick(item.label)}
                    onMouseEnter={(e) => handleMouseEnter(item.label, e.currentTarget)}
                    onMouseLeave={handleMouseLeave}
                    className={`
                      menu-item-button w-full flex items-center justify-between px-3 py-2.5 text-sm transition-colors rounded-lg relative group
                      ${isActive
                        ? 'bg-[#252E47] text-white'
                        : 'text-white/70 hover:text-white hover:bg-[#1E2742]'
                      }
                    `}
                  >
                    <div className="flex items-center">
                      {isActive && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#4F6AF0] rounded-r" />
                      )}
                      <Icon className="h-5 w-5 flex-shrink-0" style={{ marginRight: isCollapsed ? 0 : '0.75rem' }} />
                      {!isCollapsed && <span className="font-normal">{item.label}</span>}
                    </div>
                    {!isCollapsed && <ChevronRight className={`h-4 w-4 transition-transform ${openMenu === item.label ? 'rotate-90' : ''}`} />}
                  </button>
                );
              }

              return (
                <Link
                  key={item.label}
                  to={item.path!}
                  ref={(el) => (menuRefs.current[item.label] = el)}
                  onMouseEnter={(e) => handleMouseEnter(item.label, e.currentTarget)}
                  onMouseLeave={handleMouseLeave}
                  className={`
                    flex items-center px-3 py-2.5 text-sm transition-colors rounded-lg relative group
                    ${isActive
                      ? 'bg-[#252E47] text-white'
                      : 'text-white/70 hover:text-white hover:bg-[#1E2742]'
                    }
                  `}
                >
                  {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#4F6AF0] rounded-r" />
                  )}
                  <Icon className="h-5 w-5 flex-shrink-0" style={{ marginRight: isCollapsed ? 0 : '0.75rem' }} />
                  {!isCollapsed && <span className="font-normal">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {openMenu && (
        <div
          className="submenu-card fixed z-50 bg-white rounded-lg shadow-2xl border border-gray-200 p-3 w-72 animate-slideIn overflow-y-auto"
          style={{
            top: `${Math.min(submenuPosition.top, window.innerHeight - 420)}px`,
            left: `${submenuPosition.left}px`,
            maxHeight: 'calc(100vh - 32px)'
          }}
        >
          <div className="grid grid-cols-1 gap-2">
            {menuItems
              .find(item => item.label === openMenu)
              ?.subItems?.filter(subItem => {
                if (inventorySimpleMode && subItem.label === 'Purchase Orders') return false;
                return !subItem.permission || hasPermission(subItem.permission);
              })
              ?.map((subItem) => {
                const SubIcon = subItem.icon;
                const isActive = location.pathname === subItem.path;

                return (
                  <Link
                    key={subItem.path}
                    to={subItem.path}
                    onClick={() => setOpenMenu(null)}
                    className={`
                      flex items-start p-3 rounded-lg transition-all group
                      ${isActive
                        ? 'bg-[#4F6AF0] text-white shadow-md'
                        : 'hover:bg-gray-50 text-gray-700'
                      }
                    `}
                  >
                    <div className={`
                      p-2 rounded-lg flex-shrink-0
                      ${isActive
                        ? 'bg-white/20'
                        : 'bg-[#4F6AF0]/10 group-hover:bg-[#4F6AF0]/20'
                      }
                    `}>
                      <SubIcon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-[#4F6AF0]'}`} />
                    </div>
                    <div className="ml-3 flex-1">
                      <div className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-900'}`}>
                        {subItem.label}
                      </div>
                      {subItem.description && (
                        <div className={`text-xs mt-0.5 ${isActive ? 'text-white/80' : 'text-gray-500'}`}>
                          {subItem.description}
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
          </div>
        </div>
      )}

      {isCollapsed && hoveredMenu && (
        <div
          className="tooltip-card fixed z-50 bg-white rounded-lg shadow-2xl border border-gray-200 p-3 w-72 animate-slideIn overflow-y-auto"
          style={{
            top: `${Math.min(tooltipPosition.top, window.innerHeight - 420)}px`,
            left: `${tooltipPosition.left}px`,
            maxHeight: 'calc(100vh - 32px)'
          }}
          onMouseEnter={() => setHoveredMenu(hoveredMenu)}
          onMouseLeave={handleMouseLeave}
        >
          {(() => {
            const item = menuItems.find(i => i.label === hoveredMenu);
            if (!item) return null;

            if (item.subItems) {
              return (
                <div>
                  <div className="text-sm font-semibold text-gray-900 mb-3 pb-2 border-b border-gray-200">
                    {item.label}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {item.subItems
                      .filter(sub => {
                        if (inventorySimpleMode && sub.label === 'Purchase Orders') return false;
                        return !sub.permission || hasPermission(sub.permission);
                      })
                      .map((subItem) => {
                        const SubIcon = subItem.icon;
                        const isActive = location.pathname === subItem.path;

                        return (
                          <Link
                            key={subItem.path}
                            to={subItem.path}
                            onClick={handleMouseLeave}
                            className={`
                            flex items-start p-3 rounded-lg transition-all group
                            ${isActive
                                ? 'bg-[#4F6AF0] text-white shadow-md'
                                : 'hover:bg-gray-50 text-gray-700'
                              }
                          `}
                          >
                            <div className={`
                            p-2 rounded-lg flex-shrink-0
                            ${isActive
                                ? 'bg-white/20'
                                : 'bg-[#4F6AF0]/10 group-hover:bg-[#4F6AF0]/20'
                              }
                          `}>
                              <SubIcon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-[#4F6AF0]'}`} />
                            </div>
                            <div className="ml-3 flex-1">
                              <div className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-900'}`}>
                                {subItem.label}
                              </div>
                              {subItem.description && (
                                <div className={`text-xs mt-0.5 ${isActive ? 'text-white/80' : 'text-gray-500'}`}>
                                  {subItem.description}
                                </div>
                              )}
                            </div>
                          </Link>
                        );
                      })}
                  </div>
                </div>
              );
            }

            return (
              <div className="text-sm font-medium text-gray-900">
                {item.label}
              </div>
            );
          })()}
        </div>
      )}
    </>
  );
}
