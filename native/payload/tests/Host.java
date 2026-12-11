public class Host {
    public static void main(String[] args) throws Exception {
        if(Boolean.getBoolean("catfood.fixture.fonts")||Boolean.getBoolean("catfood.fixture.icons")||Boolean.getBoolean("catfood.fixture.raycast")||Boolean.getBoolean("catfood.fixture.display")||Boolean.getBoolean("catfood.fixture.playerEvents")||Boolean.getBoolean("catfood.fixture.recipes")||Boolean.getBoolean("catfood.fixture.connection")||Boolean.getBoolean("catfood.fixture.scoreboard")||Boolean.getBoolean("catfood.fixture.inputApi")||Boolean.getBoolean("catfood.fixture.packets")||Boolean.getBoolean("catfood.fixture.resources")){
            java.lang.reflect.Method command=Class.forName(Boolean.getBoolean("catfood.fixture.fonts")?System.getProperty("catfood.fixture.fontClass"):Boolean.getBoolean("catfood.fixture.icons")?System.getProperty("catfood.fixture.iconClass"):Boolean.getBoolean("catfood.fixture.raycast")?System.getProperty("catfood.fixture.raycastClass"):Boolean.getBoolean("catfood.fixture.display")?System.getProperty("catfood.fixture.displayClass"):Boolean.getBoolean("catfood.fixture.playerEvents")?System.getProperty("catfood.fixture.playerEventClass"):Boolean.getBoolean("catfood.fixture.recipes")?System.getProperty("catfood.fixture.recipeClass"):Boolean.getBoolean("catfood.fixture.connection")?System.getProperty("catfood.fixture.connectionClass"):Boolean.getBoolean("catfood.fixture.scoreboard")?System.getProperty("catfood.fixture.boardClass"):Boolean.getBoolean("catfood.fixture.inputApi")?System.getProperty("catfood.fixture.inputClass"):Boolean.getBoolean("catfood.fixture.resources")?System.getProperty("catfood.fixture.resourceClass"):System.getProperty("catfood.fixture.packetClass","catfood.fixture.PacketFixture")).getMethod("command",String.class);
            java.io.BufferedReader input=new java.io.BufferedReader(new java.io.InputStreamReader(System.in));String line;
            while((line=input.readLine())!=null){System.out.println(command.invoke(null,line));System.out.flush();}return;
        }
        if(Boolean.getBoolean("catfood.fixture.actions")){
            Class<?> game=Class.forName(System.getProperty("catfood.fixture.gameClass"));
            java.lang.reflect.Method audit=game.getMethod("fixtureActions");
            java.lang.reflect.Method clicks=game.getMethod("fixtureContainerActions");
            java.lang.reflect.Method more=game.getMethod("fixtureMoreActions");
            java.lang.reflect.Method interactions=game.getMethod("fixtureInteractions");
            java.lang.reflect.Method closes=game.getMethod("fixtureContainerCloses");
            java.lang.reflect.Method guiType=game.getMethod("fixtureGuiTypeActions");
            java.lang.reflect.Method gui=game.getMethod("fixtureGuiActions");
            java.lang.reflect.Method precise=game.getMethod("fixturePreciseActions");
            java.lang.reflect.Method rotations=game.getMethod("fixtureRotationActions");
            java.lang.reflect.Method drops=game.getMethod("fixtureDropActions");
            java.lang.reflect.Method attacks=game.getMethod("fixtureAttackActions");
            java.io.BufferedReader input=new java.io.BufferedReader(new java.io.InputStreamReader(System.in));String command;
            while((command=input.readLine())!=null){if(!command.equals("actions")&&!command.equals("container")&&!command.equals("close")&&!command.equals("interactions")&&!command.equals("more")&&!command.equals("attack")&&!command.equals("drop")&&!command.equals("rotation")&&!command.equals("precise")&&!command.equals("gui")&&!command.equals("gui-type"))throw new IllegalArgumentException(command);System.out.println((command.equals("gui-type")?guiType:command.equals("gui")?gui:command.equals("precise")?precise:command.equals("rotation")?rotations:command.equals("drop")?drops:command.equals("attack")?attacks:command.equals("actions")?audit:command.equals("container")?clicks:command.equals("close")?closes:command.equals("more")?more:interactions).invoke(null));System.out.flush();}
            return;
        }
        if(Boolean.getBoolean("catfood.fixture.transitions")) {
            Class<?> game=Class.forName(System.getProperty("catfood.fixture.gameClass"));
            java.lang.reflect.Method transition=game.getMethod("fixtureTransition",String.class);
            java.io.BufferedReader input=new java.io.BufferedReader(new java.io.InputStreamReader(System.in));
            String command;
            while((command=input.readLine())!=null) {
                transition.invoke(null,command);
                System.out.println("WORLD "+command);System.out.flush();
            }
            return;
        }
        Thread.sleep(120000);
    }
}
