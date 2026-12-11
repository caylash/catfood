package catfood.runtime.v47;

import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;

/** Copies scoreboard state in one client task, retaining no player/world/board between calls. */
public final class ScoreboardQuery implements Callable<Object[]> {
    private final Object client;
    private int textUnits,scoreCount,memberCount;
    public ScoreboardQuery(Object client){this.client=client;}
    private static Class<?> type(ClassLoader loader,String... names) throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(owner.getName()+"."+names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private String text(Object value,boolean nonempty){
        if(!(value instanceof String))throw new IllegalStateException("Invalid scoreboard text");String s=(String)value;
        if(s.length()>256||nonempty&&s.isEmpty()||(textUnits+=s.length())>1048576)throw new IllegalStateException("Scoreboard text limit exceeded");
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c==0)throw new IllegalStateException("Invalid scoreboard text");if(Character.isHighSurrogate(c)){if(++i==s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new IllegalStateException("Invalid scoreboard Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid scoreboard Unicode");}return s;
    }
    private static Collection<?> collection(Object value,int limit){
        if(!(value instanceof Collection))throw new IllegalStateException("Invalid scoreboard collection");Collection<?> result=(Collection<?>)value;if(result.size()<0||result.size()>limit)throw new IllegalStateException("Scoreboard collection limit exceeded");return result;
    }
    private static Field playerField,worldField;
    private static Class<?> boardType,objectiveType,scoreType,teamType,formatType;
    private static Method boardMethod,entityName,objectives,teams,sortedScores,display,playerTeam,objectiveName,objectiveTitle,scoreName,scoreValue,teamName,teamTitle,prefix,suffix,teamColor,members,friendly,invisible,formatted,colorName,colorIndex;
    private static boolean prepared;
    private static synchronized void prepareContext(ClassLoader loader)throws Exception {
        if(playerField!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave");
        Field p=field(game,"thePlayer","h","f_28396371"),w=field(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");
        worldField=w;playerField=p;
    }
    private static synchronized void prepare(ClassLoader loader)throws Exception {
        if(prepared)return;
        boardMethod=method(type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439"),"getScoreboard","Z","m_63054104");
        entityName=method(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"getName","e_","m_98997855");
        boardType=type(loader,"net.minecraft.scoreboard.Scoreboard","auo","net.minecraft.unmapped.C_73166169");objectiveType=type(loader,"net.minecraft.scoreboard.ScoreObjective","auk","net.minecraft.unmapped.C_30593188");
        scoreType=type(loader,"net.minecraft.scoreboard.Score","aum","net.minecraft.unmapped.C_25287165");teamType=type(loader,"net.minecraft.scoreboard.ScorePlayerTeam","aul","net.minecraft.unmapped.C_97595263");
        formatType=type(loader,"net.minecraft.util.EnumChatFormatting","a","net.minecraft.unmapped.C_49122968");
        objectives=method(boardType,"getScoreObjectives","c","m_93565632");teams=method(boardType,"getTeams","g","m_72794923");
        sortedScores=method(boardType,"getSortedScores","i","m_58722273",objectiveType);display=method(boardType,"getObjectiveInDisplaySlot","a","m_63794212",int.class);playerTeam=method(boardType,"getPlayersTeam","h","m_42132668",String.class);
        objectiveName=method(objectiveType,"getName","b","m_53291365");objectiveTitle=method(objectiveType,"getDisplayName","d","m_42112106");
        scoreName=method(scoreType,"getPlayerName","e","m_94164059");scoreValue=method(scoreType,"getScorePoints","c","m_68168285");
        teamName=method(teamType,"getRegisteredName","b","m_76154159");teamTitle=method(teamType,"getTeamName","c","m_68253775");prefix=method(teamType,"getColorPrefix","e","m_92719207");suffix=method(teamType,"getColorSuffix","f","m_59892403");
        teamColor=method(teamType,"getChatFormat","l","m_88062935");members=method(teamType,"getMembershipCollection","d","m_97938750");friendly=method(teamType,"getAllowFriendlyFire","g","m_87103140");invisible=method(teamType,"getSeeFriendlyInvisiblesEnabled","h","m_43820849");
        formatted=method(teamType,"formatString","d","m_37562640",String.class);colorName=method(formatType,"getFriendlyName","e","m_85650466");colorIndex=method(formatType,"getColorIndex","b","m_13275291");
        prepared=true;
    }
    public Object[] call() throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();prepareContext(loader);
        Object player=playerField.get(client);if(player==null)return null;Object world=worldField.get(player);if(world==null)return null;
        prepare(loader);Object board=boardMethod.invoke(world);if(board==null)return null;
        TreeMap<String,Object> objectiveMap=new TreeMap<String,Object>(),teamMap=new TreeMap<String,Object>();IdentityHashMap<Object,String> objectiveIds=new IdentityHashMap<Object,String>(),teamIds=new IdentityHashMap<Object,String>();
        for(Object objective:collection(objectives.invoke(board),128)){if(objectiveMap.size()>=128||!objectiveType.isInstance(objective))throw new IllegalStateException("Invalid scoreboard objectives");String name=text(objectiveName.invoke(objective),false);if(objectiveMap.put(name,objective)!=null)throw new IllegalStateException("Duplicate scoreboard objective");objectiveIds.put(objective,name);}
        for(Object team:collection(teams.invoke(board),128)){if(teamMap.size()>=128||!teamType.isInstance(team))throw new IllegalStateException("Invalid scoreboard teams");String name=text(teamName.invoke(team),false);if(teamMap.put(name,team)!=null)throw new IllegalStateException("Duplicate scoreboard team");teamIds.put(team,name);}
        ArrayList<Object[]> teamRows=new ArrayList<Object[]>();
        for(Map.Entry<String,Object> entry:teamMap.entrySet()){
            Object team=entry.getValue(),color=teamColor.invoke(team);if(!formatType.isInstance(color))throw new IllegalStateException("Invalid team color");int index=((Number)colorIndex.invoke(color)).intValue();if(index< -1||index>15)throw new IllegalStateException("Invalid team color index");
            TreeSet<String> names=new TreeSet<String>();for(Object member:collection(members.invoke(team),4096)){if(++memberCount>4096||!names.add(text(member,false)))throw new IllegalStateException("Invalid scoreboard team members");}
            teamRows.add(new Object[]{entry.getKey(),text(teamTitle.invoke(team),false),text(prefix.invoke(team),false),text(suffix.invoke(team),false),text(colorName.invoke(color),true),Integer.valueOf(index),friendly.invoke(team),invisible.invoke(team),names.toArray(new String[names.size()])});
        }
        ArrayList<Object[]> displays=new ArrayList<Object[]>();Object[] displayObjects=new Object[19];
        for(int slot=0;slot<19;slot++){Object objective=display.invoke(board,slot);displayObjects[slot]=objective;if(objective!=null){String name=objectiveIds.get(objective);if(name==null)throw new IllegalStateException("Unregistered displayed objective");displays.add(new Object[]{Integer.valueOf(slot),name});}}
        String playerName=text(entityName.invoke(player),true);
        Object localTeam=playerTeam.invoke(board,playerName);int sidebarSlot=1;
        if(localTeam!=null){if(!teamIds.containsKey(localTeam))throw new IllegalStateException("Unregistered local team");Object color=teamColor.invoke(localTeam);int index=((Number)colorIndex.invoke(color)).intValue();if(index>=0&&index<16&&displayObjects[3+index]!=null)sidebarSlot=3+index;}
        Object selected=displayObjects[sidebarSlot];Object[] sidebar=null;ArrayList<Object[]> objectiveRows=new ArrayList<Object[]>();
        for(Map.Entry<String,Object> entry:objectiveMap.entrySet()){
            Object objective=entry.getValue();String title=text(objectiveTitle.invoke(objective),false);ArrayList<Object[]> rows=new ArrayList<Object[]>();Set<String> names=new HashSet<String>();
            for(Object score:collection(sortedScores.invoke(board,objective),4096)){
                if(++scoreCount>4096||!scoreType.isInstance(score))throw new IllegalStateException("Scoreboard score limit exceeded");String name=text(scoreName.invoke(score),false);if(!names.add(name))throw new IllegalStateException("Duplicate scoreboard score");
                Object team=playerTeam.invoke(board,name);String teamId=team==null?null:teamIds.get(team);if(team!=null&&teamId==null)throw new IllegalStateException("Unregistered score team");
                rows.add(new Object[]{name,scoreValue.invoke(score),team==null?name:text(formatted.invoke(team,name),false),teamId});
            }
            Collections.reverse(rows);Object[][] scores=rows.toArray(new Object[rows.size()][]);objectiveRows.add(new Object[]{entry.getKey(),title,scores});
            if(objective==selected){
                ArrayList<Object[]> visible=new ArrayList<Object[]>();for(Object[] row:rows)if(!((String)row[0]).startsWith("#"))visible.add(row);
                // Match 1.8.9 GuiIngame's clipping, which counts hidden entries when skipping.
                if(visible.size()>15)visible=new ArrayList<Object[]>(visible.subList(0,Math.max(0,visible.size()-(rows.size()-15))));
                sidebar=new Object[]{Integer.valueOf(sidebarSlot),entry.getKey(),title,visible.toArray(new Object[visible.size()][])};
            }
        }
        if(playerField.get(client)!=player||worldField.get(player)!=world||boardMethod.invoke(world)!=board)throw new IllegalStateException("Scoreboard context changed while reading");
        return new Object[]{objectiveRows.toArray(new Object[objectiveRows.size()][]),teamRows.toArray(new Object[teamRows.size()][]),displays.toArray(new Object[displays.size()][]),sidebar};
    }
}
