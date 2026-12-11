const fs = require('node:fs');
const path = require('node:path');

// Use the same simulated game state through each supported namespace.
function profileFixture(profile, sourceRoot, outputRoot, options={}) {
    if(options.fonts)options.icons=true;
    if (!['oneclient','named','lunar'].includes(profile)) throw Error('Unknown fixture profile');
    const classes = {
        C_85125467: ['net.minecraft.client.gui.GuiButton','avs'],
        C_35946071: ['net.minecraft.block.properties.IProperty','amo'],
        Minecraft: ['net.minecraft.client.Minecraft','ave'],
        C_57778754: ['net.minecraft.client.entity.EntityPlayerSP','bew'],
        C_40996800: ['net.minecraft.entity.player.EntityPlayer','wn'],
        C_21828899: ['net.minecraft.util.FoodStats','xg'],
        C_87542771: ['net.minecraft.entity.player.InventoryPlayer','wm'],
        C_81721916: ['net.minecraft.entity.player.PlayerCapabilities','wl'],
        C_42232651: ['net.minecraft.entity.Entity','pk'],
        C_21461336: ['net.minecraft.entity.EntityLiving','ps'],
        C_82690114: ['net.minecraft.util.AxisAlignedBB','aug'],
        C_93577926: ['net.minecraft.client.renderer.ActiveRenderInfo','auz'],
        C_32232284: ['net.minecraft.client.renderer.entity.RenderManager','biu'],
        C_30281404: ['net.minecraft.potion.PotionEffect','pf'],
        C_57526564: ['net.minecraft.world.EnumDifficulty','oj'],
        C_97866173: ['net.minecraft.client.gui.GuiIngame','avo'],
        C_46053237: ['net.minecraft.inventory.Container','xi'],
        C_12356698: ['net.minecraft.inventory.Slot','yg'],
        C_34267874: ['net.minecraft.client.multiplayer.PlayerControllerMP','bda'],
        C_28105876: ['net.minecraft.world.biome.BiomeGenBase','ady'],
        C_64041439: ['net.minecraft.world.World','adm'],
        C_40735137: ['net.minecraft.tileentity.TileEntity','akw'],
        C_34399650: ['net.minecraft.client.multiplayer.WorldClient','bdb'],
        C_28786548: ['net.minecraft.util.EnumFacing','cq'],
        C_94584382: ['net.minecraft.util.Vec3','aui'],
        C_88708284: ['net.minecraft.item.ItemStack','zx'],
        C_98888256: ['net.minecraft.item.Item','zw'],
        C_80713356: ['net.minecraft.util.RegistryNamespaced','cx'],
        C_97075175: ['net.minecraft.nbt.NBTBase','eb'],
        C_74087615: ['net.minecraft.nbt.NBTTagCompound','dn'],
        C_79370641: ['net.minecraft.nbt.NBTTagList','du'],
        C_72103717: ['net.minecraft.entity.EntityList','pm'],
        C_85589673: ['net.minecraft.client.gui.inventory.GuiInventory','azc'],
        C_95231345: ['net.minecraft.util.IChatComponent','eu'],
        C_69136080: ['net.minecraft.util.ChatComponentText','fa'],
        C_93816630: ['net.minecraft.util.Vec3i','df'],
        C_32594356: ['net.minecraft.util.BlockPos','cj'],
        C_15815210: ['net.minecraft.block.state.IBlockState','alz'],
        C_81592558: ['net.minecraft.block.Block','afh'],
        C_24654288: ['net.minecraft.util.MovingObjectPosition','auh'],
        C_85740840: ['net.minecraft.client.gui.GuiScreen','axu'],
        C_87711245: ['net.minecraft.client.gui.inventory.GuiContainer','ayl'],
    };
    const aliases = {
        f_33079084:['theMinecraft','S'],f_28396371:['thePlayer','h'],m_20213497:['getMinecraft','A'],m_10005242:['getDebugFPS','ai'],m_78135006:['addScheduledTask','a'],
        f_78826675:['posX','s'],f_31030949:['posY','t'],f_97691941:['posZ','u'],f_24826402:['motionX','v'],f_35148123:['motionY','w'],f_21201587:['motionZ','x'],
        f_80130373:['rotationYaw','y'],f_03549461:['rotationPitch','z'],f_47825615:['onGround','C'],f_11819711:['dimension','am'],f_94306729:['worldObj','o'],
        f_41909716:['ticksExisted','W'],f_51635995:['hurtTime','au'],
        f_80036488:['fallDistance','O'],f_77844715:['capabilities','bA'],m_57296419:['getAir','az'],
        m_25185826:['getAbsorptionAmount','bN'],m_14571956:['isUsingItem','bS'],m_42839784:['getItemInUseDuration','bT'],m_91163182:['getItemInUseCount','bR'],m_18110524:['isPlayerSleeping','bJ'],
        f_97717459:['loadedEntityList','f'],m_41837471:['getEntityBoundingBox','aR'],m_64046137:['getRenderManager','af'],
        f_81460813:['objectMouseOver','s'],f_38514196:['entityHit','d'],
        f_28235293:['ingameGUI','q'],m_62518566:['setRecordPlaying','a'],
        f_25936683:['openContainer','bk'],f_66294390:['windowId','d'],f_84566804:['inventorySlots','c'],f_00184299:['slotNumber','e'],m_96527510:['getStack','d'],
        f_51003174:['playerEntities','j'],
        f_31800787:['displayWidth','d'],f_74192110:['displayHeight','e'],m_57789599:['isFullScreen','K'],
        m_48388745:['setSprinting','d'],m_68509015:['swingItem','bw'],
        f_17639899:['playerController','c'],m_01117962:['windowClick','a'],
        m_85917970:['sendUseItem','a'],m_10759796:['onPlayerRightClick','a'],m_36718273:['getBlockReachDistance','d'],
        m_19215196:['onStoppedUsingItem','c'],m_00790586:['interactWithEntitySendPacket','b'],m_13345205:['extendedReach','i'],
        m_52715402:['displayGuiScreen','a'],m_81044490:['getEntityString','b'],f_83036452:['blockRegistry','c'],
        f_94083482:['hitVec','c'],f_72698539:['sideHit','b'],f_96140729:['xCoord','a'],f_95060918:['yCoord','b'],f_88390642:['zCoord','c'],
        m_54140007:['getItemStack','p'],
        m_23235460:['getItem','b'],m_18004261:['getIdFromItem','b'],m_55287479:['getNameForObject','c'],f_01608225:['itemRegistry','e'],
        m_26390291:['getTagCompound','o'],m_65815168:['getId','a'],m_39484295:['getLong','c'],m_75677215:['getDouble','g'],m_69482637:['getString','a_'],
        m_28487305:['getByteArray','c'],m_03787618:['getIntArray','c'],m_02596842:['getKeySet','c'],m_66736330:['getTag','a'],m_89439680:['tagCount','c'],m_49349353:['get','g'],
        m_13107648:['closeScreen','n'],f_76651046:['inventorySlots','h'],
        m_67869219:['isGamePaused','V'],m_10057689:['isSingleplayer','F'],m_55681841:['isDaytime','w'],m_94969461:['getDifficulty','aa'],m_51872024:['getDifficultyId','a'],
        m_90679760:['getActivePotionEffects','bl'],m_18765928:['getPotionID','a'],m_93377630:['getAmplifier','c'],m_58936292:['getDuration','b'],m_46679593:['getIsAmbient','e'],m_34581505:['getIsShowParticles','f'],m_09573093:['getEffectName','g'],
        m_27036738:['getEntityId','F'],
        m_25174963:['getBiomeGenForCoords','b'],m_71898872:['getLightFromNeighbors','l'],
        f_37435859:['biomeID','az'],f_53376351:['biomeName','ah'],f_44238893:['temperature','ap'],f_68819846:['rainfall','aq'],
        f_67310505:['MODELVIEW','b'],f_04121695:['PROJECTION','c'],f_19076117:['VIEWPORT','a'],
        f_68565178:['renderPosX','o'],f_74828668:['renderPosY','p'],f_85791452:['renderPosZ','q'],
        f_87518512:['minX','a'],f_80314167:['minY','b'],f_85940458:['minZ','c'],f_89130367:['maxX','d'],f_98553650:['maxY','e'],f_24562106:['maxZ','f'],
        f_63336874:['isCreativeMode','d'],f_86452611:['isFlying','b'],f_77637162:['allowFlying','c'],
        m_42484344:['getMaxHealth','bu'],m_75246573:['getEyeHeight','aS'],m_90846921:['getUniqueID','aK'],
        m_48190713:['isEntityAlive','ai'],m_26067036:['isInWater','V'],m_16897760:['isInLava','ab'],m_52552341:['isBurning','at'],
        f_48390255:['experienceLevel','bB'],f_53417378:['experienceTotal','bC'],f_61630801:['experience','bD'],m_27780286:['isSprinting','aw'],m_40164672:['isSneaking','av'],m_75145386:['getTotalArmorValue','br'],
        f_29439708:['inventory','bi'],m_68650840:['getHeldItem','bA'],m_78327552:['getFoodStats','cl'],m_09697920:['getHealth','bn'],m_98997855:['getName','e_'],
        f_13682807:['currentItem','c'],f_35249023:['mainInventory','a'],f_60602012:['stackSize','b'],m_33380262:['getDisplayName','q'],m_30227787:['getItemDamage','h'],
        f_52412003:['armorInventory','b'],m_02549920:['getMaxStackSize','c'],m_74550539:['getMaxDamage','j'],m_47232453:['isItemStackDamageable','e'],
        m_08839739:['getWorldTime','L'],m_29515665:['getFoodLevel','a'],m_83442988:['sendChatMessage','e'],
        m_46919241:['getSaturationLevel','e'],m_13949261:['getTotalWorldTime','K'],m_68511828:['isRaining','S'],m_44230367:['isThundering','R'],
        m_28323918:['addChatMessage','a'],
        m_34545824:['addScheduledTask','a'],
        f_92501186:['inGameHasFocus','w'],f_70816363:['currentScreen','m'],
        m_32364273:['getX','n'],m_62825721:['getY','o'],m_23514936:['getZ','p'],
        m_09893682:['isBlockLoaded','e'],m_77852500:['getBlockState','p'],
        m_22523433:['isBlockLoaded','a'],
        m_41958956:['getBlock','c'],m_63461719:['getIdFromBlock','a'],m_44446722:['getUnlocalizedName','a'],m_14593609:['getMetaFromState','c'],
        m_85711859:['rayTrace','a'],m_76126067:['getBlockPos','a'],f_92820457:['typeOfHit','a'],C_25850426:['MovingObjectType','a'],
    };
    Object.assign(aliases,{
        m_29116903:['keyTyped','a'],
        m_23755539:['mouseClicked','a'],m_47537840:['mouseReleased','b'],
        f_78519977:['buttonList','n'],f_92999450:['id','k'],f_99054304:['xPosition','h'],f_24716782:['yPosition','i'],f_64784750:['width','f'],f_00173992:['height','g'],f_35112386:['displayString','j'],f_89460239:['enabled','l'],f_59331544:['visible','m'],
        f_05230747:['width','l'],f_07021018:['height','m'],
        m_71565527:['func_178894_a','a'],
        m_74675380:['getProperties','b'],m_22168822:['getName','a'],m_58167554:['getName','a'],
        m_35311407:['setRotation','b'],f_74900774:['prevRotationYaw','A'],f_45219594:['prevRotationPitch','B'],
        m_15592321:['dropOneItem','a'],m_41462154:['attackEntity','a'],f_10849498:['classToNameMap','g'],m_40611090:['getTileEntity','s'],
        f_26916838:['loadedTileEntityList','h'],
        m_37972101:['getWorld','z'],m_98430793:['getPos','v'],m_36387514:['isInvalid','x'],m_55164141:['writeToNBT','b']
    });
    const packetClasses={C_03562565:['net.minecraft.network.Packet','ff'],C_04635774:['net.minecraft.network.PacketBuffer','em'],C_35369014:['net.minecraft.network.EnumPacketDirection','fg'],C_98834311:['net.minecraft.network.EnumConnectionState','el'],C_88014908:['net.minecraft.client.network.NetHandlerPlayClient','bcy'],C_05587068:['net.minecraft.network.NetworkManager','ek'],PacketFixture:['catfood.fixture.PacketFixture','PacketFixture']};
    if(options.packets){Object.assign(classes,packetClasses);Object.assign(aliases,{m_55181026:['getNetHandler','u'],f_62887500:['netManager','c'],f_32499547:['channel','k'],f_56494702:['attrKeyConnectionState','c'],m_29151135:['getById','a'],m_04439178:['getPacket','a'],m_26121671:['getPacketId','a'],m_13296744:['readPacketData','a'],m_17566769:['writePacketData','b']});}
    const resourceClasses={C_22168528:['net.minecraft.util.ResourceLocation','jy'],C_39524089:['net.minecraft.util.RegistrySimple','dd'],C_53396390:['net.minecraft.client.audio.ISound','bpj'],C_70106630:['net.minecraft.client.audio.PositionedSoundRecord','bpf'],C_95503740:['net.minecraft.client.audio.SoundHandler','bpz'],C_26934808:['net.minecraft.potion.Potion','pe'],C_24720596:['net.minecraft.enchantment.Enchantment','aci'],ResourceFixture:['catfood.fixture.ResourceFixture','ResourceFixture']};
    if(options.resources){Object.assign(classes,resourceClasses);Object.assign(aliases,{m_08508000:['getSoundHandler','W'],m_71903807:['getKeys','c'],m_65457132:['getObject','a'],m_71125592:['getIDForObject','b'],m_27822537:['getUnlocalizedName','a'],f_60912233:['sndRegistry','e'],C_94767121:['AttenuationType','a'],f_76649173:['NONE','a'],m_94760620:['getSound','a'],m_76360080:['playSound','a'],m_46369840:['stopSound','b'],m_92956382:['isSoundPlaying','c'],f_82050280:['field_180150_I','I'],f_00979005:['id','H'],m_14916878:['getName','a'],f_45011914:['locationEnchantments','E'],f_24269289:['effectId','B']});}
    const inputClasses={C_31402669:['net.minecraft.util.IntHashMap','nm'],C_23708450:['net.minecraft.client.settings.KeyBinding','avb'],C_43718703:['net.minecraft.client.gui.ScaledResolution','avr'],InputFixture:['catfood.fixture.InputFixture','InputFixture']};
    if(options.inputApi){Object.assign(classes,inputClasses);Object.assign(aliases,{f_01666888:['hash','b'],f_12238520:['pressed','h'],m_31350030:['getKeyCode','i'],m_48437315:['onTick','a'],m_27254692:['lookup','a'],m_39119333:['getScaledWidth','a'],m_16103615:['getScaledHeight','b']});}
    const boardClasses={C_49122968:['net.minecraft.util.EnumChatFormatting','a'],C_30593188:['net.minecraft.scoreboard.ScoreObjective','auk'],C_25287165:['net.minecraft.scoreboard.Score','aum'],C_97595263:['net.minecraft.scoreboard.ScorePlayerTeam','aul'],C_73166169:['net.minecraft.scoreboard.Scoreboard','auo'],BoardFixture:['catfood.fixture.BoardFixture','BoardFixture']};
    if(options.scoreboard){Object.assign(classes,boardClasses);Object.assign(aliases,{m_63054104:['getScoreboard','Z'],m_85650466:['getFriendlyName','e'],m_13275291:['getColorIndex','b'],m_53291365:['getName','b'],m_42112106:['getDisplayName','d'],m_94164059:['getPlayerName','e'],m_68168285:['getScorePoints','c'],m_76154159:['getRegisteredName','b'],m_68253775:['getTeamName','c'],m_92719207:['getColorPrefix','e'],m_59892403:['getColorSuffix','f'],m_88062935:['getChatFormat','l'],m_87103140:['getAllowFriendlyFire','g'],m_43820849:['getSeeFriendlyInvisiblesEnabled','h'],m_37562640:['formatString','d'],m_97938750:['getMembershipCollection','d'],m_93565632:['getScoreObjectives','c'],m_72794923:['getTeams','g'],m_63794212:['getObjectiveInDisplaySlot','a'],m_42132668:['getPlayersTeam','h'],m_58722273:['getSortedScores','i']});}
    if(options.chat){classes.ChatPacket=['catfood.fixture.ChatPacket','ChatPacket'];Object.assign(aliases,{C_25179823:['Serializer','a'],m_70186969:['jsonToComponent','a'],m_30058393:['getUnformattedText','c'],m_42269114:['getFormattedText','d']});}
    const connectionClasses={C_88014908:['net.minecraft.client.network.NetHandlerPlayClient','bcy'],C_97147141:['net.minecraft.client.network.NetworkPlayerInfo','bdc'],C_06007608:['net.minecraft.world.WorldSettings','adp'],C_91543234:['net.minecraft.client.multiplayer.ServerData','bde'],GameProfile:['com.mojang.authlib.GameProfile','com.mojang.authlib.GameProfile'],ConnectionFixture:['catfood.fixture.ConnectionFixture','ConnectionFixture']};
    if(options.connection){Object.assign(classes,connectionClasses);Object.assign(aliases,{C_36868821:['GameType','a'],m_55181026:['getNetHandler','u'],m_14477822:['getPlayerInfoMap','d'],m_15269411:['getGameProfile','a'],m_77971615:['getResponseTime','c'],m_10134581:['getGameType','b'],m_93267006:['getDisplayName','k'],m_96727339:['getID','a'],m_51006294:['getName','b'],m_42269114:['getFormattedText','d'],m_73689431:['getCurrentServerData','D'],m_91382817:['getClientBrand','w'],f_20279990:['serverName','a'],f_01631523:['serverIP','b']});}
    const recipeClasses={C_70737137:['net.minecraft.item.crafting.CraftingManager','abt'],C_30892219:['net.minecraft.item.crafting.IRecipe','abs'],C_55756098:['net.minecraft.item.crafting.ShapedRecipes','abv'],C_84171032:['net.minecraft.item.crafting.ShapelessRecipes','abw'],ShapedOreRecipe:['net.minecraftforge.oredict.ShapedOreRecipe','net.minecraftforge.oredict.ShapedOreRecipe'],ShapelessOreRecipe:['net.minecraftforge.oredict.ShapelessOreRecipe','net.minecraftforge.oredict.ShapelessOreRecipe'],RecipeFixture:['catfood.fixture.RecipeFixture','RecipeFixture']};
    if(options.recipes){Object.assign(classes,Object.fromEntries(Object.entries(recipeClasses).filter(([name])=>profile!=='lunar'||!['ShapedOreRecipe','ShapelessOreRecipe'].includes(name))));Object.assign(aliases,{m_32081319:['getInstance','a'],m_34508213:['getRecipeList','b'],m_66362834:['getRecipeOutput','b'],f_28520497:['recipeWidth','a'],f_39868388:['recipeHeight','b'],f_56782558:['recipeItems','c'],f_97412240:['copyIngredientNBT','e'],f_53450098:['recipeItems','b']});}
    const statusClasses={C_26934808:['net.minecraft.potion.Potion','pe'],PlayerEventsFixture:['catfood.fixture.PlayerEventsFixture','PlayerEventsFixture']};
    if(options.playerEvents){Object.assign(classes,statusClasses);Object.assign(aliases,{f_26407825:['theWorld','f'],f_82050280:['field_180150_I','I'],f_00979005:['id','H']});}
    const displayClasses={C_76792751:['net.minecraft.client.settings.GameSettings','avh'],C_38554624:['net.minecraft.client.resources.I18n','bnq'],C_88121482:['net.minecraft.client.resources.Locale','bnt'],DisplayFixture:['catfood.fixture.DisplayFixture','DisplayFixture']};
    if(options.display){Object.assign(classes,displayClasses);Object.assign(aliases,{f_58088711:['gameSettings','t'],f_24379561:['fovSetting','aI'],f_38408446:['gammaSetting','aJ'],f_16434998:['guiScale','aL'],f_30640995:['language','aN'],f_57743530:['forceUnicodeFont','aO'],f_06955029:['hideGUI','aA'],f_33865429:['thirdPersonView','aB'],f_49683873:['i18nLocale','a'],f_70417737:['properties','a'],m_54126296:['format','a']});}
    const raycastClasses={RaycastFixture:['catfood.fixture.RaycastFixture','RaycastFixture']};
    if(options.raycast){Object.assign(classes,raycastClasses);Object.assign(aliases,{m_50152735:['isAreaLoaded','a'],m_39818017:['rayTraceBlocks','a']});}
    const iconClasses={C_37925375:['net.minecraft.client.renderer.GlStateManager','bfl'],C_23014920:['net.minecraft.client.gui.FontRenderer','avn'],C_22168528:['net.minecraft.util.ResourceLocation','jy'],C_83717615:['net.minecraft.client.renderer.texture.TextureMap','bmh'],C_52359403:['net.minecraft.client.renderer.texture.AbstractTexture','bly'],C_82920792:['net.minecraft.client.renderer.texture.TextureManager','bmj'],C_14999373:['net.minecraft.client.renderer.RenderHelper','avc'],C_84615110:['net.minecraft.client.renderer.entity.RenderItem','bjh'],IconFixture:['catfood.fixture.IconFixture','IconFixture']};
    if(options.icons){Object.assign(classes,iconClasses);Object.assign(aliases,{f_26407825:['theWorld','f'],f_21497584:['fontRendererObj','k'],m_84598725:['getRenderItem','ag'],m_65924382:['getTextureManager','P'],m_73216943:['copy','k'],f_33518325:['zLevel','a'],m_88764363:['renderItemIntoGUI','a'],m_28591838:['renderItemAndEffectIntoGUI','b'],m_69117106:['renderItemOverlayIntoGUI','a'],m_28358909:['enableGUIStandardItemLighting','c'],m_79158255:['setActiveTexture','g'],m_20466433:['bindTexture','i'],m_65380947:['alphaFunc','a'],m_55656894:['tryBlendFuncSeparate','a'],m_33736929:['enableTexture2D','w'],m_52015173:['disableTexture2D','x'],m_65692258:['enableAlpha','d'],m_94088189:['enableBlend','l'],m_62426402:['enableDepth','j'],m_31619385:['disableFog','n'],m_04437956:['disableLighting','f'],m_64365553:['color','c'],m_50954362:['clearColor','a'],m_94091499:['depthMask','a'],m_85656715:['depthFunc','c'],m_61633217:['colorMask','a'],m_17123242:['getTexture','b'],f_81085627:['locationBlocksTexture','g'],f_49682300:['glTextureId','a'],f_79480756:['blur','b'],f_72619256:['mipmap','c'],f_73589103:['blurLast','d'],f_85423224:['mipmapLast','e']});}
    const fontClasses={C_23014920:iconClasses.C_23014920,C_52500310:['net.minecraft.client.resources.IResourceManager','bni'],C_65593626:['net.minecraft.client.resources.IResourceManagerReloadListener','bnj'],C_67935091:['net.minecraft.client.resources.IReloadableResourceManager','bng'],FontFixture:['catfood.fixture.FontFixture','FontFixture']};
    if(options.fonts){Object.assign(classes,fontClasses);Object.assign(aliases,{m_11332062:['getResourceManager','Q'],m_53526000:['registerReloadListener','a'],f_30706543:['FONT_HEIGHT','a'],m_09235706:['getStringWidth','a'],m_11445413:['drawString','a'],f_60959653:['posX','i'],f_85565820:['posY','j'],f_39818106:['red','m'],f_85293190:['green','o'],f_15886489:['blue','n'],f_05426864:['alpha','p'],f_56142666:['textColor','q'],f_54450819:['randomStyle','r'],f_11210598:['boldStyle','s'],f_89745975:['italicStyle','t'],f_28543058:['underlineStyle','u'],f_76264799:['strikethroughStyle','v']});}
    const files=[];
    for(const [name,targets] of Object.entries(classes)) {
        const sourceFile=options.fonts&&fontClasses[name]?path.join(__dirname,'fonts',name+'.java'):options.icons&&iconClasses[name]?path.join(__dirname,'icons',name+'.java'):options.raycast&&raycastClasses[name]?path.join(__dirname,'raycast',name+'.java'):options.display&&displayClasses[name]?path.join(__dirname,'display',name+'.java'):options.playerEvents&&statusClasses[name]?path.join(__dirname,'player-events',name+'.java'):options.recipes&&recipeClasses[name]?path.join(__dirname,'recipes',name+'.java'):options.connection&&(connectionClasses[name]||name==='C_95231345')?path.join(__dirname,'connection',name+'.java'):options.chat&&(name==='C_95231345'||name==='ChatPacket')?path.join(__dirname,'chat',name+'.java'):options.scoreboard&&boardClasses[name]?path.join(__dirname,'scoreboard',name+'.java'):options.inputApi&&inputClasses[name]?path.join(__dirname,'input-api',name+'.java'):options.resources&&resourceClasses[name]?path.join(__dirname,'resources',name+'.java'):options.packets&&packetClasses[name]?path.join(__dirname,'packets',name+'.java'):path.join(sourceRoot,name==='Minecraft'?'client':'unmapped',name+'.java');
        if(profile==='oneclient'&&!(((options.packets||options.resources||options.display||options.icons)&&name==='Minecraft')||((options.scoreboard||options.raycast)&&name==='C_64041439')||(options.chat&&(name==='C_98834311'||name==='PacketFixture'))||(options.connection&&['Minecraft','C_57778754'].includes(name))||(options.icons&&name==='C_88708284')||(options.recipes&&name==='C_34267874')||(options.playerEvents&&['Minecraft','C_40996800','C_21828899','C_57778754'].includes(name)))){files.push(sourceFile);continue;}
        let input=fs.readFileSync(sourceFile,'utf8');
        if(options.fonts&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_52500310;\nimport net.minecraft.unmapped.FontFixture;').replace('public class Minecraft {','public class Minecraft {\n    public final FontFixture.Resources fixtureResources=new FontFixture.Resources();\n    public C_52500310 m_11332062(){return FontFixture.mode.equals(\"no-resources\")?null:fixtureResources;}');
        if(options.icons&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_84615110;\nimport net.minecraft.unmapped.C_23014920;\nimport net.minecraft.unmapped.C_82920792;').replace('public class Minecraft {','public class Minecraft {\n    public C_23014920 f_21497584=new C_23014920();\n    private final C_84615110 fixtureItemRenderer=new C_84615110();\n    private final C_82920792 fixtureTextures=new C_82920792();\n    public C_84615110 m_84598725(){return fixtureItemRenderer;}\n    public C_82920792 m_65924382(){return fixtureTextures;}');
        if(options.icons&&name==='C_88708284')input=input.replace('public class C_88708284 {','public class C_88708284 {\n    public C_88708284 m_73216943(){return IconFixture.copy(this);}');
        if(options.display&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_76792751;').replace('public class Minecraft {','public class Minecraft {\n    public C_76792751 f_58088711=new C_76792751.Shadow();');
        if(options.packets&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_88014908;').replace('public class Minecraft {','public class Minecraft {\n    public C_88014908 m_55181026() throws Exception { return catfood.fixture.PacketFixture.handler(this); }');
        if((options.playerEvents||options.icons)&&name==='Minecraft')input=input.replace('    public C_24654288 f_81460813', '    public C_64041439 f_26407825=f_28396371==null?null:f_28396371.f_94306729;\n    public C_24654288 f_81460813');
        if(options.playerEvents&&name==='C_40996800')input=input.replace('    public float m_09697920() {','    public float m_09697920() {\n        if(Boolean.getBoolean("catfood.fixture.playerEvents"))return PlayerEventsFixture.health();').replace('public int m_75145386() {','public int m_75145386() {if(Boolean.getBoolean("catfood.fixture.playerEvents"))return PlayerEventsFixture.armor();');
        if(options.playerEvents&&name==='C_21828899')input=input.replace('public int m_29515665() {','public int m_29515665() {if(Boolean.getBoolean("catfood.fixture.playerEvents"))return PlayerEventsFixture.hunger();');
        if(options.playerEvents&&name==='C_57778754')input=input.replace('public java.util.Collection<C_30281404> m_90679760() {','public java.util.Collection<C_30281404> m_90679760() {if(Boolean.getBoolean("catfood.fixture.playerEvents"))return PlayerEventsFixture.effects();');
        if(options.recipes&&name==='C_34267874')input=input.replace('        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Container click ran off the client thread");','        if(Boolean.getBoolean("catfood.fixture.recipes"))return RecipeFixture.click(window,slot,button,mode,player);\n        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Container click ran off the client thread");');
        if(options.connection&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_88014908;\nimport net.minecraft.unmapped.C_91543234;\nimport net.minecraft.unmapped.ConnectionFixture;').replace('public class Minecraft {','public class Minecraft {\n    public C_88014908 m_55181026(){return ConnectionFixture.handler();}\n    public C_91543234 m_73689431(){return ConnectionFixture.server();}').replace('public boolean m_10057689() {','public boolean m_10057689() { if(Boolean.getBoolean("catfood.fixture.connection"))return ConnectionFixture.local();');
        if(options.connection&&name==='C_57778754')input=input.replace('public class C_57778754 extends C_40996800 {','public class C_57778754 extends C_40996800 {\n    public String m_91382817(){return ConnectionFixture.brand();}');
        if(options.resources&&name==='Minecraft')input=input.replace('package net.minecraft.client;','package net.minecraft.client;\nimport net.minecraft.unmapped.C_95503740;\nimport net.minecraft.unmapped.ResourceFixture;').replace('public class Minecraft {','public class Minecraft {\n    private static final C_95503740 fixtureSoundHandler=new C_95503740();\n    static { ResourceFixture.seed(); }\n    public C_95503740 m_08508000(){ResourceFixture.client();return fixtureSoundHandler;}');
        if(options.raycast&&name==='C_64041439')input=input.replace('public class C_64041439 {','public class C_64041439 {\n    public boolean m_50152735(C_32594356 low,C_32594356 high,boolean allowEmpty){return RaycastFixture.loaded(this,low,high,allowEmpty); }\n    public C_24654288 m_39818017(C_94584382 from,C_94584382 to,boolean liquid,boolean ignore,boolean last){return RaycastFixture.trace(this,from,to,liquid,ignore,last); }');
        if(options.scoreboard&&name==='C_64041439')input=input.replace('public class C_64041439 {','public class C_64041439 {\n    public C_73166169 m_63054104(){return BoardFixture.read(this);}');
        if(options.chat&&name==='C_98834311')input=input.replace('id==2?new catfood.fixture.PacketFixture.Buffer()','id==2?new catfood.fixture.ChatPacket()').replace('return type==catfood.fixture.PacketFixture.Data.class?', 'return type==catfood.fixture.ChatPacket.class?2:type==catfood.fixture.PacketFixture.Data.class?');
        if(options.chat&&name==='PacketFixture')input=input.replace('        if(command.startsWith("inject:"))','        if(command.startsWith("chat:")){String[] parts=command.split(":",3);String json=new String(java.util.Base64.getDecoder().decode(parts[2]),java.nio.charset.StandardCharsets.UTF_8);peer.writeAndFlush(new catfood.fixture.ChatPacket(json,Integer.parseInt(parts[1]))).sync();return "chat";}\n        if(command.startsWith("chatraw:")){peer.writeAndFlush(new catfood.fixture.ChatPacket(java.util.Base64.getDecoder().decode(command.substring(8)))).sync();return "chatraw";}\n        if(command.startsWith("chatburst:")){int count=Integer.parseInt(command.substring(10));for(int i=0;i<count;i++)peer.write(new catfood.fixture.ChatPacket("{\\"text\\":\\"burst\\"}",0));peer.flush();return "chatburst";}\n        if(command.startsWith("inject:"))');
        if(profile==='oneclient'){const destination=path.join(outputRoot,name==='Minecraft'?'net/minecraft/client/Minecraft.java':name==='PacketFixture'?'catfood/fixture/PacketFixture.java':name==='GameProfile'?'com/mojang/authlib/GameProfile.java':name==='ShapedOreRecipe'||name==='ShapelessOreRecipe'?'net/minecraftforge/oredict/'+name+'.java':'net/minecraft/unmapped/'+name+'.java');fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,input);files.push(destination);continue;}
        const index=profile==='named'?0:1,target=targets[index],simple=target.split('.').at(-1);
        let source=input.replace(/^package[^;]+;\s*/,'').replace(/^import net\.minecraft\.[^;]+;\s*/gm,'');
        if(options.packets&&profile==='lunar')source=source.replaceAll('catfood.fixture.PacketFixture','PacketFixture').replaceAll('catfood.fixture.ChatPacket','ChatPacket');
        const replacements={...aliases,...classes};
        source=source.replace(/\b(?:Minecraft|ResourceFixture|InputFixture|BoardFixture|ConnectionFixture|RecipeFixture|PlayerEventsFixture|DisplayFixture|RaycastFixture|IconFixture|FontFixture|C_\d+|[fm]_\d+)\b/g,key=>replacements[key]?.[index]||key);
        if(options.resources&&name==='C_24720596'&&profile==='named')source=source.replace('getUnlocalizedName','getName');
        if(options.preciseNiceName&&name==='C_34267874')source=source.replace(/\bfunc_178894_a\b/g,'isPlayerRightClickingOnEntity');
        source=source.replace('public class '+target,'public class '+simple).replace('public interface '+target,'public interface '+simple).replace('public enum '+target,'public enum '+simple).replaceAll('public '+target+'(','public '+simple+'(').replaceAll('private '+target+'(','private '+simple+'(');
        const packageName=target.includes('.')?target.slice(0,target.lastIndexOf('.')):'';
        if(packageName)source='package '+packageName+';\n'+source;
        const destination=path.join(outputRoot,...target.split('.'))+'.java';
        fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,source);
        files.push(destination);
    }
    return files;
}
module.exports={profileFixture};
