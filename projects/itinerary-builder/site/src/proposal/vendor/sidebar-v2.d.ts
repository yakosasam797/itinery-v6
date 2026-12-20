import type { ComponentType, ReactNode } from 'react';
import type { IconName, MenuItem } from '../../../../src/index';
export interface V2NavItem {id:string;label:string;icon:IconName;count?:number;href?:string;onSelect?:()=>void;children?:V2NavItem[];defaultExpanded?:boolean;expanded?:boolean;onExpandedChange?:(expanded:boolean)=>void}
export interface SidebarV2Props {navGroups:{id:string;label?:string;items:V2NavItem[]}[];activeNavId:string;collapsed?:boolean;onCollapsedChange?:(collapsed:boolean)=>void;onNavigate?:()=>void;variant?:'rail'|'drawer';workspaceMenu?:MenuItem[];openRecords?:ReactNode;className?:string;notes?:{label:string;count?:number;onOpen:()=>void;onAdd?:()=>void};credits?:{used:number;total:number;onUpgrade?:()=>void}}
export const SidebarV2:ComponentType<SidebarV2Props>;
